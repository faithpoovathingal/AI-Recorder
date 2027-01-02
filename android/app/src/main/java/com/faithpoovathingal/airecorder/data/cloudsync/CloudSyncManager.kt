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
            conn.connectTimeout = 15000
            conn.readTimeout = 120000
            conn.setRequestProperty("X-API-Key", apiKey)
            conn.setRequestProperty("X-Device-Id", android.provider.Settings.Secure.ANDROID_ID.take(12))
            conn.setFixedLengthStreamingMode(file.length().toInt())

            FileInputStream(file).use { input -> conn.outputStream.use { out -> input.copyTo(out) } }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
            val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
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
            conn.connectTimeout = 15000
            conn.readTimeout = 120000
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

    private val AUDIO_KINDS = setOf("mp3", "m4a", "wav", "ogg", "aac", "flac", "3gp", "webm", "opus")

    /** Resolves writable transcripts dir (public Documents if allowed, else app-private filesDir so sync always works). */
    fun writableTranscriptsDir(context: Context): File {
        val pub = File(
            android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOCUMENTS),
            com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage.transcripts,
        )
        return runCatching {
            pub.mkdirs()
            val probe = File(pub, ".wprobe")
            probe.writeText("ok")
            probe.delete()
            pub
        }.getOrElse {
            File(context.filesDir, "Transcripts").apply { mkdirs() }
        }
    }

    /** Resolves writable recordings dir (public Documents if allowed, else app-private filesDir). */
    fun writableRecordingsDir(context: Context): File {
        val pub = File(
            android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOCUMENTS),
            com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage.recordings,
        )
        return runCatching {
            pub.mkdirs()
            val probe = File(pub, ".wprobe")
            probe.writeText("ok")
            probe.delete()
            pub
        }.getOrElse {
            File(context.filesDir, "Recordings").apply { mkdirs() }
        }
    }

    /**
     * Pulls any transcripts and audio files from Oracle Cloud that are missing locally or newer
     * on the server. Falls back to app-private filesDir when All Files Access isn't granted.
     */
    suspend fun pullMissingTranscripts(context: Context): Result<Int> = withContext(Dispatchers.IO) {
        try {
            val store = SettingsStore(context)
            if (!store.cloudSyncEnabled.first()) return@withContext Result.success(0)
            val remote = listRemote(context, 0L).getOrElse { err ->
                Log.w(TAG, "Cloud list failed: ${err.message}")
                return@withContext Result.failure(err)
            }
            val docsDir = writableTranscriptsDir(context)
            val audioDir = writableRecordingsDir(context)

            val sanitize = { s: String ->
                com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage.sanitize(s)
            }
            val localTxtByKey = docsDir.listFiles()
                .orEmpty()
                .filter { it.isFile && it.extension.equals("txt", ignoreCase = true) }
                .sortedBy { it.lastModified() }
                .associateBy { sanitize(it.nameWithoutExtension).lowercase() }

            var pulled = 0
            val cloudTxtUpdatedAt = mutableMapOf<String, Long>()
            for (rf in remote) {
                val kind = rf.kind.lowercase()
                val isTxt = kind == "txt"
                val isAudio = kind in AUDIO_KINDS
                if (!isTxt && !isAudio) continue

                val cleanTitle = sanitize(rf.title).ifBlank { if (isTxt) "Transcript" else "Recording" }
                val cleanKey = cleanTitle.lowercase()
                val serverMs = if (rf.updatedAt > 1_000_000_000_000L) rf.updatedAt else rf.updatedAt * 1000L
                if (isTxt) {
                    val prev = cloudTxtUpdatedAt[cleanKey] ?: 0L
                    if (serverMs > prev) cloudTxtUpdatedAt[cleanKey] = serverMs
                }
                val targetFile = if (isTxt) {
                    localTxtByKey[cleanKey] ?: File(docsDir, "$cleanTitle.txt")
                } else {
                    File(audioDir, "$cleanTitle.$kind")
                }
                val needsPull = !targetFile.exists() || (serverMs > targetFile.lastModified() + 3000L)
                if (!needsPull) continue

                val downloaded = download(context, rf.id).getOrNull() ?: continue
                if (downloaded.second.isNotEmpty()) {
                    targetFile.writeBytes(downloaded.second)
                    if (serverMs > 0L) targetFile.setLastModified(serverMs)
                    pulled++
                }
            }

            // Push any local transcripts in Documents/AI Recorder/Transcripts/ missing or newer than Oracle Cloud
            var pushedTxt = 0
            for ((cleanKey, file) in localTxtByKey) {
                if (!file.isFile || file.length() == 0L) continue
                val cleanTitle = sanitize(file.nameWithoutExtension).ifBlank { "Transcript" }
                val cloudMs = cloudTxtUpdatedAt[cleanKey]
                val needsPush = cloudMs == null || (file.lastModified() > cloudMs + 5000L)
                if (needsPush) {
                    val res = upload(context, file, cleanTitle, "txt", "phone")
                    if (res.isSuccess) pushedTxt++
                }
            }

            // Also push any local recordings in Documents/AI Recorder/Recordings/ not yet on Oracle Cloud
            val cloudAudioKeys = remote
                .filter { it.kind.lowercase() in AUDIO_KINDS }
                .map {
                    val t = sanitize(it.title).lowercase()
                    "$t|${it.kind.lowercase()}"
                }
                .toSet()

            var pushedAudio = 0
            for (file in audioDir.listFiles().orEmpty()) {
                if (!file.isFile || file.length() == 0L) continue
                val ext = file.extension.lowercase()
                if (ext !in AUDIO_KINDS) continue
                val cleanTitle = sanitize(file.nameWithoutExtension).ifBlank { "Recording" }
                if ("${cleanTitle.lowercase()}|$ext" !in cloudAudioKeys) {
                    val res = upload(context, file, cleanTitle, ext, "phone")
                    if (res.isSuccess) pushedAudio++
                }
            }

            Log.i(TAG, "Cloud sync finished: pulled=$pulled, pushedTxt=$pushedTxt, pushedAudio=$pushedAudio (remote=${remote.size})")
            Result.success(pulled)
        } catch (t: Throwable) {
            Log.w(TAG, "Cloud pull skipped: ${t.message}")
            Result.failure(t)
        }
    }

    /** Finds or pulls the matching audio file for a transcript title from Oracle Cloud. */
    suspend fun findOrPullAudio(context: Context, title: String): File? = withContext(Dispatchers.IO) {
        val cleanTitle = com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage
            .sanitize(title).ifBlank { "Recording" }
        val audioDir = File(
            android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOCUMENTS),
            com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage.recordings,
        ).apply { mkdirs() }

        // 1. Check local Recordings folder first
        for (ext in AUDIO_KINDS) {
            val f = File(audioDir, "$cleanTitle.$ext")
            if (f.exists() && f.length() > 0L) return@withContext f
        }

        // 2. Otherwise check Oracle Cloud Sync
        try {
            val store = SettingsStore(context)
            if (!store.cloudSyncEnabled.first()) return@withContext null
            val remote = listRemote(context, 0L).getOrNull() ?: return@withContext null
            val match = remote.firstOrNull { rf ->
                rf.kind.lowercase() in AUDIO_KINDS &&
                    com.faithpoovathingal.airecorder.data.audio.AIRecorderStorage.sanitize(rf.title)
                        .equals(cleanTitle, ignoreCase = true)
            } ?: return@withContext null
            val downloaded = download(context, match.id).getOrNull() ?: return@withContext null
            if (downloaded.second.isNotEmpty()) {
                val out = File(audioDir, "$cleanTitle.${match.kind.lowercase()}")
                out.writeBytes(downloaded.second)
                return@withContext out
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Audio pull failed: ${t.message}")
        }
        null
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
