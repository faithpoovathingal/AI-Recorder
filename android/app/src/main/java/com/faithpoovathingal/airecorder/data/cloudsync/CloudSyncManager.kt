package com.faithpoovathingal.airecorder.data.cloudsync

import android.content.Context
import android.util.Log
import com.faithpoovathingal.airecorder.data.audio.RecordingsRepository
import com.faithpoovathingal.airecorder.data.settings.SettingsStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * Google Photos-style cloud sync: after every finished transcript, auto-push to Oracle.
 * On PC, the Companion app polls Oracle and pulls new files. PC edits push back up.
 * Both phone and PC always converge on the latest version (same file id = same title).
 */
object CloudSyncManager {

    private const val TAG = "CloudSync"
    const val DEFAULT_SERVER = ""

    // Cached last-sync marker (SharedPreferences) so we know what's new
    private const val PREFS = "cloud_sync"

    /** Upload a transcript file to Oracle. Returns server id on success. */
    suspend fun upload(
        context: Context,
        file: File,
        title: String,
        kind: String = "txt",
        origin: String = "phone",
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val store = SettingsStore(context)
            val server = store.syncServerUrl.first().ifBlank { DEFAULT_SERVER }.trimEnd('/')
            val apiKey = store.syncApiKey.first()
                ?: throw Exception("No API key configured")

            val url = URL("$server/upload?title=${URLEncoder.encode(title, "UTF-8")}&kind=$kind&origin=$origin")
            val conn = url.openConnection() as HttpURLConnection
            conn.requestMethod = "POST"
            conn.doOutput = true
            conn.connectTimeout = 10000
            conn.readTimeout = 30000
            conn.setRequestProperty("X-API-Key", apiKey)
            conn.setRequestProperty("X-Device-Id", android.provider.Settings.Secure.ANDROID_ID.take(12))
            conn.setFixedLengthStreamingMode(file.length().toInt())

            FileInputStream(file).use { input -> conn.outputStream.use { out -> input.copyTo(out) } }

            val code = conn.responseCode
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            conn.disconnect()

            if (code !in 200..299) throw Exception("Upload failed HTTP $code: $body")

            Log.d(TAG, "Uploaded '$title' ($kind, ${file.length()} bytes) → Oracle")
            // Parse the id from response
            val json = org.json.JSONObject(body)
            json.optString("id", "")
        }.onFailure { Log.e(TAG, "Upload error: ${it.message}", it) }
    }

    /**
     * Auto-upload a finished transcript (called right after Gemini finishes).
     * Silently skips if cloud sync is disabled or no network.
     */
    suspend fun autoUploadTranscript(context: Context, txtFile: File, title: String) {
        try {
            val store = SettingsStore(context)
            if (!store.cloudSyncEnabled.first()) return
            upload(context, txtFile, title, "txt", "phone")
        } catch (t: Throwable) {
            Log.w(TAG, "Auto-upload skipped: ${t.message}")
        }
    }

    /** List all cloud files newer than since (for PC sync or phone "restore" view). */
    suspend fun listRemote(
        context: Context,
        since: Long = 0,
    ): Result<List<CloudFile>> = withContext(Dispatchers.IO) {
        runCatching {
            val store = SettingsStore(context)
            val server = store.syncServerUrl.first().ifBlank { DEFAULT_SERVER }.trimEnd('/')
            val apiKey = store.syncApiKey.first()
                ?: throw Exception("No API key")

            val url = URL("$server/list?since=$since")
            val conn = url.openConnection() as HttpURLConnection
            conn.connectTimeout = 10000
            conn.readTimeout = 15000
            conn.setRequestProperty("X-API-Key", apiKey)

            val body = conn.inputStream.bufferedReader().use { it.readText() }
            conn.disconnect()

            val arr = org.json.JSONObject(body).getJSONArray("files")
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                CloudFile(
                    id = o.getString("id"),
                    title = o.getString("title"),
                    kind = o.getString("kind"),
                    size = o.getLong("size"),
                    mtime = o.getLong("mtime"),
                    updatedAt = o.getLong("updated_at"),
                    origin = o.optString("origin", "phone"),
                )
            }
        }.onFailure { Log.e(TAG, "List error: ${it.message}", it) }
    }

    /** Download a file's content from Oracle. */
    suspend fun download(
        context: Context,
        fileId: String,
    ): Result<Pair<String, ByteArray>> = withContext(Dispatchers.IO) {
        runCatching {
            val store = SettingsStore(context)
            val server = store.syncServerUrl.first().ifBlank { DEFAULT_SERVER }.trimEnd('/')
            val apiKey = store.syncApiKey.first().ifBlank { throw Exception("No API key") }

            val url = URL("$server/file?id=$fileId")
            val conn = url.openConnection() as HttpURLConnection
            conn.connectTimeout = 10000
            conn.readTimeout = 20000
            conn.setRequestProperty("X-API-Key", apiKey)

            val content = conn.inputStream.readBytes()
            val title = conn.getHeaderField("Content-Disposition")
                ?.substringAfter("filename=")
                ?.removeSurrounding("\"")
                ?.let { java.net.URLDecoder.decode(it, "UTF-8") }
                ?.removeSuffix(".txt")?.removeSuffix(".docx")?.removeSuffix(".pdf")
                ?: "Untitled"
            conn.disconnect()
            Pair(title, content)
        }
    }

    /** Sync one file's PC-edited content back up (PC pushes newer version). */
    suspend fun pushEdit(
        context: Context,
        title: String,
        content: ByteArray,
        kind: String = "txt",
    ): Result<String> = withContext(Dispatchers.IO) {
        val tmp = File(context.cacheDir, "cloud_push_${System.currentTimeMillis()}.$kind")
        try {
            tmp.writeBytes(content)
            upload(context, tmp, title, kind, "pc")
        } finally {
            tmp.delete()
        }
    }
}

data class CloudFile(
    val id: String,
    val title: String,
    val kind: String,
    val size: Long,
    val mtime: Long,
    val updatedAt: Long,
    val origin: String,
)
