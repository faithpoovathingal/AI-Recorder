package com.faithpoovathingal.airecorder.data.cloudsync

import android.content.Context
import android.util.Log
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.faithpoovathingal.airecorder.data.db.SessionDatabase
import com.faithpoovathingal.airecorder.data.settings.SettingsStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * Uploads a finished recording session to the Oracle v2 API:
 * 1. POST /session            → metadata + markers + pipeline_status
 * 2. POST /session-file       → audio_master (m4a)
 * 3. POST /session-file       → live_draft (json)
 *
 * Retries automatically on network failure. Zero compute on the server.
 */
class SessionSyncWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    companion object {
        const val KEY_SESSION_ID = "session_id"
        private const val TAG = "SessionSyncWorker"
    }

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val sessionId = inputData.getString(KEY_SESSION_ID) ?: return@withContext Result.failure()
        val db = SessionDatabase.get(applicationContext)
        val store = SettingsStore(applicationContext)
        val server = store.syncServerUrl.first().trimEnd('/')
        val apiKey = store.syncApiKey.first()

        val session = db.sessionDao().get(sessionId)
        if (session == null) {
            Log.w(TAG, "Session $sessionId not found")
            return@withContext Result.failure()
        }

        try {
            // ---- 1. POST /session metadata ----
            val markers = db.markerDao().getForSession(sessionId)
            val sessionJson = JSONObject().apply {
                put("session_id", sessionId)
                put("title", session.title)
                put("pipeline_status", session.pipelineStatus)
                put("origin", "phone")
                put("created_at", session.createdAt)
                put("meta", JSONObject().apply {
                    put("language", "ml-IN")
                    put("distance_mode", session.distanceMode)
                    put("duration_ms", session.durationMs)
                })
                put("markers", JSONArray().apply {
                    for (m in markers) {
                        put(JSONObject().apply {
                            put("marker_id", m.markerId)
                            put("timestamp_ms", m.timestampMs)
                            put("type", m.type)
                            put("note", m.note)
                        })
                    }
                })
            }
            httpPostJson("$server/session", sessionJson, apiKey)

            // ---- 2. POST /session-file audio_master ----
            val audioFile = File(session.audioMasterPath)
            if (audioFile.exists()) {
                httpPostBinary(
                    "$server/session-file?session_id=${URLEncoder.encode(sessionId, "UTF-8")}&kind=audio_master",
                    audioFile.readBytes(), apiKey,
                )
            }

            // ---- 3. POST /session-file live_draft ----
            if (session.liveDraftJson.isNotBlank() && session.liveDraftJson != "[]") {
                httpPostBinary(
                    "$server/session-file?session_id=${URLEncoder.encode(sessionId, "UTF-8")}&kind=live_draft",
                    session.liveDraftJson.toByteArray(Charsets.UTF_8), apiKey,
                )
            }

            db.sessionDao().updateSyncStatus(sessionId, "synced", System.currentTimeMillis())
            Log.d(TAG, "Session $sessionId fully synced to Oracle")
            Result.success(workDataOf("synced" to true))
        } catch (t: Throwable) {
            Log.e(TAG, "Sync failed for $sessionId", t)
            db.sessionDao().updateSyncStatus(sessionId, "failed", System.currentTimeMillis())
            Result.retry()
        }
    }

    private fun httpPostJson(urlStr: String, json: JSONObject, apiKey: String) {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 10000
            readTimeout = 30000
            setRequestProperty("X-API-Key", apiKey)
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
        }
        conn.outputStream.use { it.write(json.toString().toByteArray(Charsets.UTF_8)) }
        val code = conn.responseCode
        conn.disconnect()
        if (code !in 200..299) throw Exception("POST $urlStr → HTTP $code")
    }

    private fun httpPostBinary(urlStr: String, data: ByteArray, apiKey: String) {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 10000
            readTimeout = 120000  // large audio files
            setFixedLengthStreamingMode(data.size)
            setRequestProperty("X-API-Key", apiKey)
            setRequestProperty("Content-Type", "application/octet-stream")
        }
        conn.outputStream.use { it.write(data) }
        val code = conn.responseCode
        conn.disconnect()
        if (code !in 200..299) throw Exception("POST $urlStr → HTTP $code")
    }
}
