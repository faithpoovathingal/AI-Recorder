package com.faithpoovathingal.airecorder.data.gemini

import android.content.Context
import android.net.Uri
import android.util.Log
import com.faithpoovathingal.airecorder.data.audio.AudioMetadataReader
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

data class QuotaExceededException(
    val retryAfterSeconds: Long,
    val detailedMessage: String,
) : Exception("Gemini API Quota Limit Reached. Resets in $retryAfterSeconds seconds.")

object GeminiTranscriber {

    private const val TAG = "GeminiTranscriber"
    const val DEFAULT_API_KEY = ""

    // Time window on the SAME intact uploaded audio file (prevents summarizing 1-2 hr audio into 5 pages)
    private const val WINDOW_THRESHOLD_MS = 22 * 60 * 1000L
    private const val WINDOW_SIZE_MS = 15 * 60 * 1000L

    data class UploadedFile(val name: String, val uri: String, val mimeType: String)

    private data class StreamResult(val text: String, val finishReason: String)

    suspend fun transcribe(
        context: Context,
        source: String,
        apiKeys: List<String> = listOf(DEFAULT_API_KEY),
        language: com.faithpoovathingal.airecorder.data.settings.AppLanguage = com.faithpoovathingal.airecorder.data.settings.AppLanguage.MALAYALAM,
        onProgress: (status: String, partialText: String?) -> Unit = { _, _ -> },
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val keys = apiKeys.map { it.trim() }.filter { it.isNotBlank() }.distinct().ifEmpty { listOf(DEFAULT_API_KEY) }
            val resolvedFile = resolveSourceFile(context, source)
            val durationMs = runCatching {
                AudioMetadataReader.read(context, resolvedFile.absolutePath).durationMs
            }.getOrDefault(0L)

            val sizeMb = (resolvedFile.length() / (1024 * 1024)).coerceAtLeast(1)

            // Upload once with the first key that still has quota
            var uploaded: UploadedFile? = null
            var uploadKey: String? = null
            var lastQuota: QuotaExceededException? = null

            for ((idx, key) in keys.withIndex()) {
                try {
                    uploaded = uploadFile(resolvedFile, key) { percent, mb ->
                        onProgress("Uploading audio (key ${idx + 1}/${keys.size}): $percent% ($mb / $sizeMb MB)...", null)
                    }
                    uploadKey = key
                    break
                } catch (q: QuotaExceededException) {
                    lastQuota = q
                    onProgress("API key ${idx + 1} limit reached. Switching to next key...", null)
                }
            }

            val up = uploaded ?: throw (lastQuota ?: RuntimeException("Audio upload failed"))
            try {
                if (durationMs > WINDOW_THRESHOLD_MS) {
                    transcribeLongAudioInWindows(up, keys, durationMs, language, onProgress)
                } else {
                    transcribeSingleAudio(up, keys, language, onProgress)
                }
            } finally {
                uploadKey?.let { deleteFile(up.name, it) }
            }
        }.onFailure { Log.e(TAG, "Transcription failed", it) }
    }

    private fun transcribeSingleAudio(
        uploaded: UploadedFile,
        keys: List<String>,
        language: com.faithpoovathingal.airecorder.data.settings.AppLanguage,
        onProgress: (status: String, partialText: String?) -> Unit,
    ): String {
        onProgress("Audio uploaded. Starting full transcription...", null)
        val firstResult = generateTranscriptStream(
            uploaded = uploaded,
            apiKeys = keys,
            prompt = buildSinglePassPrompt(language),
            prefixText = null,
            onStream = { status, partial -> onProgress(status, partial) },
            onRetryWait = { msg -> onProgress(msg, null) },
        )

        val fullTranscript = StringBuilder(firstResult.text.trim())
        var lastFinish = firstResult.finishReason
        var pass = 1
        while (lastFinish == "MAX_TOKENS" && pass <= 5) {
            val current = fullTranscript.toString()
            val contRes = generateTranscriptStream(
                uploaded = uploaded,
                apiKeys = keys,
                prompt = buildContinuationPrompt(current.takeLast(800), null),
                prefixText = current,
                onStream = { status, partial -> onProgress("Continuing ($status)", "$current\n\n$partial") },
                onRetryWait = { msg -> onProgress("Continuing: $msg", current) },
            )
            val chunk = contRes.text.trim()
            if (chunk.isBlank()) break
            fullTranscript.append("\n\n").append(chunk)
            lastFinish = contRes.finishReason
            pass++
        }
        return fullTranscript.toString()
    }

    /**
     * Transcribes >22 min recordings using time-window prompts on the SAME intact uploaded audio file.
     * Prevents Gemini from summarizing 1.5 hr audio into 5 pages, without ever cutting the audio file.
     */
    private fun transcribeLongAudioInWindows(
        uploaded: UploadedFile,
        keys: List<String>,
        durationMs: Long,
        language: com.faithpoovathingal.airecorder.data.settings.AppLanguage,
        onProgress: (status: String, partialText: String?) -> Unit,
    ): String {
        val windows = mutableListOf<Pair<Long, Long>>()
        var cursor = 0L
        while (cursor < durationMs) {
            val end = (cursor + WINDOW_SIZE_MS).coerceAtMost(durationMs)
            if (durationMs - end in 1L..180_000L) {
                windows.add(Pair(cursor, durationMs))
                break
            }
            windows.add(Pair(cursor, end))
            cursor = end
        }

        val fullTranscript = StringBuilder()

        for (i in windows.indices) {
            val (startMs, endMs) = windows[i]
            val winNum = i + 1
            val totalWins = windows.size
            val startTag = formatTimestamp(startMs)
            val endTag = formatTimestamp(endMs)
            val label = "Segment $winNum/$totalWins ($startTag–$endTag)"

            val previousTail = if (i > 0) {
                fullTranscript.toString().lines().filter { it.isNotBlank() }.takeLast(4).joinToString("\n")
            } else ""

            val prompt = if (i == 0) buildFirstWindowPrompt(startTag, endTag, language) else buildNextWindowPrompt(startTag, endTag, previousTail, language)

            val prefix = fullTranscript.toString().ifBlank { null }
            onProgress("$label: Starting...", prefix)

            val res = generateTranscriptStream(
                uploaded = uploaded,
                apiKeys = keys,
                prompt = prompt,
                prefixText = prefix,
                onStream = { status, partial ->
                    val merged = if (prefix != null) "$prefix\n\n$partial" else partial
                    onProgress("$label: $status", merged)
                },
                onRetryWait = { msg -> onProgress("$label: $msg", prefix) },
            )

            var segText = res.text.trim()
            var finishReason = res.finishReason
            var contPass = 1
            while (finishReason == "MAX_TOKENS" && contPass <= 3 && segText.isNotBlank()) {
                val running = if (prefix != null) "$prefix\n\n$segText" else segText
                val contRes = generateTranscriptStream(
                    uploaded = uploaded,
                    apiKeys = keys,
                    prompt = buildContinuationPrompt(segText.takeLast(800), endTag),
                    prefixText = running,
                    onStream = { status, partial ->
                        onProgress("$label (cont.): $status", "$running\n\n$partial")
                    },
                    onRetryWait = { msg -> onProgress("$label: $msg", running) },
                )
                val extra = contRes.text.trim()
                if (extra.isBlank()) break
                segText = "$segText\n\n$extra"
                finishReason = contRes.finishReason
                contPass++
            }

            if (segText.isNotBlank()) {
                if (fullTranscript.isNotEmpty()) fullTranscript.append("\n\n")
                fullTranscript.append(segText)
            }
        }

        return fullTranscript.toString()
    }

    private fun formatTimestamp(ms: Long): String {
        val totalSec = ms / 1000L
        val h = totalSec / 3600L
        val m = (totalSec % 3600L) / 60L
        val s = totalSec % 60L
        return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)
    }

    private fun buildSinglePassPrompt(lang: com.faithpoovathingal.airecorder.data.settings.AppLanguage): String =
        """You are an expert ${lang.name} transcriber. Transcribe the ENTIRE interview recording verbatim into ${lang.name} from the first second to the very last second.
Strict Rules:
1. Transcribe the complete discussion word-for-word without skipping, summarizing, or shortening anything.
2. Identify speakers consistently as '${lang.speakerLabel} 1:', '${lang.speakerLabel} 2:' (or specific names if introduced in the conversation).
3. Start the document with:
   # [A short descriptive heading in ${lang.name} reflecting the discussion topic]
   <u>[A one-line subtitle in ${lang.name} describing the context of the conversation]</u>
4. Format every dialogue turn on its own paragraph with bold speaker label:
   **${lang.speakerLabel} 1:** [Text in ${lang.name}]
   **${lang.speakerLabel} 2:** [Text in ${lang.name}]
5. Capture laughter or pauses parenthetically in ${lang.name}.
6. ${lang.scriptRule}"""

    private fun buildFirstWindowPrompt(startTag: String, endTag: String, lang: com.faithpoovathingal.airecorder.data.settings.AppLanguage): String =
        """You are an expert ${lang.name} transcriber. Transcribe ONLY the time portion from $startTag to $endTag of this audio recording verbatim in ${lang.name}.
Strict Rules:
1. Transcribe every single spoken word between $startTag and $endTag word-for-word without skipping, summarizing, or compressing anything. Do NOT transcribe past $endTag.
2. Identify speakers consistently as '${lang.speakerLabel} 1:', '${lang.speakerLabel} 2:' (or specific names if introduced).
3. Start the document with:
   # [A short descriptive heading in ${lang.name} reflecting the discussion topic]
   <u>[A one-line subtitle in ${lang.name} describing the context of the conversation]</u>
4. Format every dialogue turn on its own paragraph with bold speaker label:
   **${lang.speakerLabel} 1:** [Text in ${lang.name}]
   **${lang.speakerLabel} 2:** [Text in ${lang.name}]
5. Capture laughter or pauses parenthetically in ${lang.name}.
6. ${lang.scriptRule}"""

    private fun buildNextWindowPrompt(startTag: String, endTag: String, previousTail: String, lang: com.faithpoovathingal.airecorder.data.settings.AppLanguage): String {
        val ctx = if (previousTail.isNotBlank()) {
            "\nThe previous segment (ending around $startTag) finished with:\n\"\"\"\n$previousTail\n\"\"\"\nContinue seamlessly from right after those words.\n"
        } else ""
        return """You are an expert ${lang.name} transcriber. Transcribe ONLY the time portion from $startTag to $endTag of this audio recording verbatim in ${lang.name}.$ctx
Strict Rules:
1. Do NOT repeat any title, heading, subtitle, or lines already transcribed before $startTag.
2. Transcribe every single spoken word between $startTag and $endTag word-for-word without skipping, summarizing, or compressing anything.
3. Keep the same speaker labels ('${lang.speakerLabel} 1:', '${lang.speakerLabel} 2:', or names used previously).
4. Format every dialogue turn on its own paragraph with bold speaker label:
   **വ്യക്തി 1:** [Text in Malayalam]
   **വ്യക്തി 2:** [Text in Malayalam]
5. Capture laughter or pauses parenthetically in Malayalam, e.g. (ചിരിക്കുന്നു).
6. Use standard Malayalam punctuation and spelling."""
    }

    private fun buildContinuationPrompt(previousTail: String, endTag: String?): String {
        val bound = if (endTag != null) "up to $endTag" else "all the way to the very end of the recording"
        return """The transcript so far ended right at these lines:
---
$previousTail
---

Continue transcribing the REMAINDER of this audio verbatim in Malayalam from immediately after those lines $bound.
Strict Rules:
1. Do NOT repeat the lines above, nor repeat any title/heading/subtitle.
2. Start immediately with the very next spoken dialogue in **വ്യക്തി 1:** / **വ്യക്തി 2:** format.
3. Transcribe every remaining word without summarizing or skipping."""
    }

    private fun resolveSourceFile(context: Context, source: String): File {
        if (!source.startsWith("content://")) {
            val f = File(source)
            if (f.exists()) return f
        }
        val uri = Uri.parse(source)
        val ext = context.contentResolver.getType(uri)?.substringAfterLast('/')?.ifBlank { "mp3" } ?: "mp3"
        val tmp = File(context.cacheDir, "gemini_source.$ext")
        context.contentResolver.openInputStream(uri)?.use { input ->
            tmp.outputStream().use { output -> input.copyTo(output) }
        }
        return tmp
    }

    private fun uploadFile(
        file: File,
        apiKey: String,
        onUploadProgress: (percent: Int, mbUploaded: Long) -> Unit,
    ): UploadedFile {
        val fileSize = file.length()
        val mimeType = when (file.extension.lowercase()) {
            "m4a", "mp4", "aac" -> "audio/mp4"
            "wav" -> "audio/x-wav"
            "ogg" -> "audio/ogg"
            else -> "audio/mpeg"
        }

        val initUrl = "https://generativelanguage.googleapis.com/upload/v1beta/files?key=$apiKey"
        val meta = JSONObject().put("file", JSONObject().put("display_name", file.name))
        val initConn = (URL(initUrl).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 30_000
            readTimeout = 60_000
            setRequestProperty("X-Goog-Upload-Protocol", "resumable")
            setRequestProperty("X-Goog-Upload-Command", "start")
            setRequestProperty("X-Goog-Upload-Header-Content-Length", fileSize.toString())
            setRequestProperty("X-Goog-Upload-Header-Content-Type", mimeType)
            setRequestProperty("Content-Type", "application/json")
        }
        initConn.outputStream.use { it.write(meta.toString().toByteArray(Charsets.UTF_8)) }

        if (initConn.responseCode !in 200..299) {
            val err = initConn.errorStream?.bufferedReader()?.use { it.readText() }.orEmpty()
            parseQuotaError(initConn.responseCode, err)?.let { throw it }
            error("Gemini upload initiation failed: ${initConn.responseCode}")
        }

        val uploadUrl = initConn.getHeaderField("x-goog-upload-url")
            ?: error("Gemini upload initiation failed: missing upload URL")

        val uploadConn = (URL(uploadUrl).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 30_000
            readTimeout = 120_000
            setFixedLengthStreamingMode(fileSize)
            setRequestProperty("Content-Length", fileSize.toString())
            setRequestProperty("X-Goog-Upload-Offset", "0")
            setRequestProperty("X-Goog-Upload-Command", "upload, finalize")
        }

        var bytesUploaded = 0L
        val buffer = ByteArray(64 * 1024)
        FileInputStream(file).use { input ->
            while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                uploadConn.outputStream.write(buffer, 0, read)
                bytesUploaded += read
                val percent = (bytesUploaded * 100 / fileSize).toInt().coerceIn(0, 100)
                onUploadProgress(percent, bytesUploaded / (1024 * 1024))
            }
        }

        if (uploadConn.responseCode !in 200..299) {
            val err = uploadConn.errorStream?.bufferedReader()?.use { it.readText() }.orEmpty()
            parseQuotaError(uploadConn.responseCode, err)?.let { throw it }
            error("Gemini upload failed: ${uploadConn.responseCode}")
        }

        val respText = uploadConn.inputStream.bufferedReader().use { it.readText() }
        val json = JSONObject(respText).getJSONObject("file")
        return UploadedFile(json.getString("name"), json.getString("uri"), mimeType)
    }

    /**
     * Streams a transcription attempt, rotating across MULTIPLE API keys and models.
     * - Per-minute 429 on a key -> immediately switch to the next key.
     * - Daily-exhausted key (limit: 0) -> marked dead for this call, never retried.
     * - Only when EVERY usable key is per-minute limited -> wait the retryDelay countdown, then resume.
     */
    private fun generateTranscriptStream(
        uploaded: UploadedFile,
        apiKeys: List<String>,
        prompt: String,
        prefixText: String?,
        onStream: (status: String, partialText: String) -> Unit,
        onRetryWait: (status: String) -> Unit,
    ): StreamResult {
        // Full-intelligence Flash models only — NO -lite models (lite models skip/summarize Malayalam!)
        val models = listOf(
            "gemini-3.6-flash",
            "gemini-3.5-flash",
            "gemini-3.8-flash",
            "gemini-3-flash-preview",
            "gemini-flash-latest",
        )

        val body = JSONObject().apply {
            put("contents", JSONArray().put(JSONObject().apply {
                put("parts", JSONArray().apply {
                    put(JSONObject().apply {
                        put("file_data", JSONObject().apply {
                            put("mime_type", uploaded.mimeType)
                            put("file_uri", uploaded.uri)
                        })
                    })
                    put(JSONObject().apply {
                        put("text", prompt)
                    })
                })
            }))
            put("generationConfig", JSONObject().apply {
                put("maxOutputTokens", 65536)
            })
        }

        val exhaustedKeys = mutableSetOf<Int>()   // daily quota dead for this call
        val perMinLimited = mutableSetOf<Int>()   // recoverable after cooldown
        var lastError: Throwable? = null

        for (cycle in 0 until 4) {
            var attemptMade = false
            var maxWaitSec = 0L

            for (ki in apiKeys.indices) {
                if (ki in exhaustedKeys || ki in perMinLimited) continue
                val key = apiKeys[ki]
                val keyLabel = "Key ${ki + 1}/${apiKeys.size}"

                for (model in models) {
                    attemptMade = true
                    var conn: HttpURLConnection? = null
                    try {
                        onRetryWait("$keyLabel: Connecting to $model...")
                        Log.d(TAG, "Cycle ${cycle + 1} $keyLabel: requesting $model")
                        val url = "https://generativelanguage.googleapis.com/v1beta/models/$model:streamGenerateContent?alt=sse&key=$key"
                        conn = (URL(url).openConnection() as HttpURLConnection).apply {
                            requestMethod = "POST"
                            doOutput = true
                            connectTimeout = 30_000
                            // Full Flash models need ~60-120s to ingest long audio before first token
                            readTimeout = 180_000
                            setRequestProperty("Content-Type", "application/json")
                            setRequestProperty("Accept", "text/event-stream")
                        }
                        conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }

                        val code = conn.responseCode
                        Log.d(TAG, "$keyLabel $model responded HTTP $code")

                        if (code == 200) {
                            onRetryWait("$keyLabel: Connected ($model), processing audio...")
                            val fullText = StringBuilder()
                            var wordCount = 0
                            var lastFinishReason = "STOP"
                            val reader = conn.inputStream.bufferedReader(Charsets.UTF_8)
                            var line: String?

                            while (reader.readLine().also { line = it } != null) {
                                val currentLine = line?.trim().orEmpty()
                                if (currentLine.startsWith("data: ")) {
                                    val jsonStr = currentLine.removePrefix("data: ").trim()
                                    if (jsonStr.isNotBlank()) {
                                        runCatching {
                                            val root = JSONObject(jsonStr)
                                            val candidates = root.optJSONArray("candidates")
                                            val candidate = candidates?.optJSONObject(0)
                                            val finish = candidate?.optString("finishReason").orEmpty()
                                            if (finish.isNotBlank()) lastFinishReason = finish

                                            val content = candidate?.optJSONObject("content")
                                            val parts = content?.optJSONArray("parts")
                                            if (parts != null) {
                                                for (pIdx in 0 until parts.length()) {
                                                    val partText = parts.optJSONObject(pIdx)?.optString("text").orEmpty()
                                                    if (partText.isNotEmpty()) {
                                                        fullText.append(partText)
                                                        wordCount = fullText.count { it == ' ' || it == '\n' }
                                                        onStream("Transcribing ($model, $keyLabel)... ($wordCount words)", fullText.toString())
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }

                            if (fullText.isNotBlank()) {
                                return StreamResult(fullText.toString(), lastFinishReason)
                            } else {
                                lastError = RuntimeException("$model returned empty stream")
                                Log.w(TAG, "$keyLabel $model returned empty stream")
                            }
                        } else {
                            val err = conn.errorStream?.bufferedReader()?.use { it.readText() }.orEmpty()
                            Log.w(TAG, "$keyLabel $model HTTP $code: ${err.take(250)}")
                            val quotaEx = parseQuotaError(code, err)

                            if (quotaEx != null) {
                                if (err.contains("per day", ignoreCase = true) && err.contains("limit: 0", ignoreCase = true)) {
                                    // This key's daily quota is gone — stop using it entirely
                                    exhaustedKeys.add(ki)
                                    lastError = quotaEx
                                    onRetryWait("$keyLabel daily limit reached. Switching to next key...")
                                    break // next key
                                }
                                // Per-minute limit — mark and move to the next key immediately
                                perMinLimited.add(ki)
                                maxWaitSec = maxOf(maxWaitSec, quotaEx.retryAfterSeconds)
                                lastError = quotaEx
                                onRetryWait("$keyLabel per-minute limit hit. Switching to next key...")
                                break // next key
                            }

                            val isTransientHighDemand = code in listOf(500, 502, 503, 504) ||
                                err.contains("high demand", ignoreCase = true) ||
                                err.contains("UNAVAILABLE", ignoreCase = true) ||
                                err.contains("spike", ignoreCase = true) ||
                                err.contains("overloaded", ignoreCase = true)

                            lastError = RuntimeException("Model $model returned HTTP $code: $err")

                            if (isTransientHighDemand) {
                                for (sec in 4L downTo 1) {
                                    onRetryWait("$keyLabel: High demand ($model). Trying next in ${sec}s...")
                                    Thread.sleep(1000)
                                }
                            } else {
                                onRetryWait("$keyLabel: $model unavailable ($code). Switching model...")
                                Thread.sleep(400)
                            }
                        }
                    } catch (t: Throwable) {
                        Log.w(TAG, "$keyLabel $model failed: ${t.message}")
                        lastError = t
                        onRetryWait("$keyLabel: $model busy (${t.message?.take(30)}). Trying next model...")
                        Thread.sleep(2000)
                    } finally {
                        runCatching { conn?.disconnect() }
                    }
                }
            }

            // Every usable key is per-minute limited -> cool down, then resume with keys restored
            val usableKeys = apiKeys.indices.filter { it !in exhaustedKeys }
            if (usableKeys.isNotEmpty() && usableKeys.all { it in perMinLimited }) {
                val wait = maxWaitSec.coerceAtLeast(10L)
                for (sec in wait downTo 1) {
                    onRetryWait("All ${usableKeys.size} API key(s) hit per-minute limit. Auto-resuming in ${sec}s...")
                    Thread.sleep(1000)
                }
                perMinLimited.clear()
            } else if (!attemptMade) {
                // All keys exhausted (daily)
                throw lastError ?: QuotaExceededException(0, "All API keys have reached their daily limit.")
            }
        }
        throw lastError ?: RuntimeException("All Gemini transcription attempts failed.")
    }

    private fun parseQuotaError(responseCode: Int, errorBody: String): QuotaExceededException? {
        if (responseCode != 429 && !errorBody.contains("quota", ignoreCase = true) && !errorBody.contains("RESOURCE_EXHAUSTED", ignoreCase = true)) {
            return null
        }
        var delaySec = 45L
        runCatching {
            val root = JSONObject(errorBody)
            val error = root.optJSONObject("error")
            val msg = error?.optString("message", errorBody) ?: errorBody

            val details = error?.optJSONArray("details")
            if (details != null) {
                for (i in 0 until details.length()) {
                    val d = details.optJSONObject(i)
                    val retryDelay = d?.optString("retryDelay", "")
                    if (!retryDelay.isNullOrBlank()) {
                        retryDelay.removeSuffix("s").substringBefore('.').toLongOrNull()?.let {
                            if (it > 0) delaySec = it + 2
                        }
                    }
                }
            }

            val match = Regex("""wait\s+(\d+)s""", RegexOption.IGNORE_CASE).find(msg)
            if (match != null) {
                match.groupValues[1].toLongOrNull()?.let { delaySec = it + 2 }
            }

            return QuotaExceededException(delaySec, msg)
        }
        return QuotaExceededException(delaySec, "Gemini API rate limit reached. Resets in $delaySec seconds.")
    }

    private fun deleteFile(fileName: String, apiKey: String) {
        runCatching {
            val delUrl = "https://generativelanguage.googleapis.com/v1beta/$fileName?key=$apiKey"
            val conn = (URL(delUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "DELETE"
                connectTimeout = 10000
                readTimeout = 10000
            }
            conn.responseCode
        }
    }

    /**
     * Rewrites the selected Malayalam/Manglish sentence or paragraph into clean, flowing
     * first-person Malayalam book narrative using the configured Gemini API keys.
     */
    private fun splitForRewriteChunks(text: String, maxChars: Int = 3200): List<String> {
        val clean = text.trim()
        if (clean.length <= maxChars) return listOf(clean)
        val paras = clean.split(Regex("\\n{2,}"))
        val chunks = mutableListOf<String>()
        val cur = StringBuilder()
        for (raw in paras) {
            val p = raw.trim()
            if (p.isEmpty()) continue
            val addLen = if (cur.isNotEmpty()) p.length + 2 else p.length
            if (cur.length + addLen <= maxChars) {
                if (cur.isNotEmpty()) cur.append("\n\n")
                cur.append(p)
                continue
            }
            if (cur.isNotEmpty()) {
                chunks.add(cur.toString())
                cur.clear()
            }
            if (p.length <= maxChars) {
                cur.append(p)
            } else {
                var i = 0
                while (i < p.length) {
                    val end = minOf(i + maxChars, p.length)
                    chunks.add(p.substring(i, end))
                    i = end
                }
            }
        }
        if (cur.isNotEmpty()) chunks.add(cur.toString())
        return if (chunks.isEmpty()) listOf(clean) else chunks
    }

    suspend fun rewriteAsBookNarrative(
        selectedText: String,
        apiKeys: List<String>,
        contextBefore: String = "",
        contextAfter: String = "",
        language: com.faithpoovathingal.airecorder.data.settings.AppLanguage = com.faithpoovathingal.airecorder.data.settings.AppLanguage.MALAYALAM,
        fullDocument: Boolean = false,
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val keys = apiKeys.map { it.trim() }.filter { it.isNotBlank() }.distinct()
            if (keys.isEmpty()) error("No Gemini API key configured. Add one in Settings.")

            val models = listOf(
                "gemini-3.6-flash",
                "gemini-3.8-flash",
                "gemini-3-flash-preview",
                "gemini-flash-latest",
                "gemini-2.5-flash",
                "gemini-2.5-flash-lite",
            )

            fun rewriteChunk(chunk: String, ctxB: String, ctxA: String): String {
                val ctxBlock = buildString {
                    if (ctxB.isNotBlank()) {
                        append("BEFORE: ")
                        append(ctxB.takeLast(450))
                        append("\n")
                    }
                    append("<<<SELECTED>>>\n")
                    append(chunk)
                    append("\n<<<END>>>\n")
                    if (ctxA.isNotBlank()) {
                        append("AFTER: ")
                        append(ctxA.take(250))
                    }
                }
                val strictRule = if (fullDocument) {
                    "- CRITICAL — ZERO OMISSION: Preserve 100% of every fact, detail, event, anecdote, name, relationship, place, date, number, quote, and even minor/passing remarks. Do NOT summarize, condense, shorten, skip, or drop ANY information—even details that seem less important must remain in full.\n- Keep the complete richness of the source; only remove filler sounds, stutters, speaker labels (**${language.speakerLabel} 1:**, etc.), and Q&A framing while converting smoothly into first-person narrative."
                } else {
                    "- Merge Q&A/interview lines into direct first-person narrative. Remove speaker labels (**${language.speakerLabel} 1:**, etc.) and question framing.\n- Preserve every fact, name, place, date, and emotional detail accurately."
                }
                val prompt = """
                    Rewrite ONLY <<<SELECTED>>> into seamless first-person ${language.name} book prose.
                    $strictRule
                    - Match tone, tense, and continuity with BEFORE and AFTER without repeating them. Fix spelling/fillers.
                    - ${language.scriptRule}
                    - Output ONLY the rewritten ${language.name} text with no extra commentary.

                    $ctxBlock
                """.trimIndent()

                val payload = JSONObject().apply {
                    put("contents", JSONArray().put(
                        JSONObject().put("parts", JSONArray().put(JSONObject().put("text", prompt)))
                    ))
                    put("generationConfig", JSONObject().apply {
                        put("temperature", 0.1)
                        put("maxOutputTokens", (chunk.length * 4).coerceIn(2048, 16384))
                        put("thinkingConfig", JSONObject().put("thinkingBudget", 0))
                    })
                }.toString()

                var lastErr: Throwable? = null
                for (key in keys) {
                    for (model in models) {
                        var conn: HttpURLConnection? = null
                        try {
                            val url = "https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent?key=$key"
                            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                                requestMethod = "POST"
                                doOutput = true
                                connectTimeout = 15000
                                readTimeout = 90000
                                setRequestProperty("Content-Type", "application/json")
                            }
                            conn.outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
                            val code = conn.responseCode
                            if (code !in 200..299) {
                                val errBody = conn.errorStream?.bufferedReader()?.use { it.readText() }.orEmpty()
                                val shortErr = runCatching {
                                    JSONObject(errBody).optJSONObject("error")?.optString("message", "").orEmpty()
                                }.getOrDefault("").ifBlank { errBody.take(180) }
                                android.util.Log.w("GeminiRewrite", "$model HTTP $code: $shortErr")
                                val quota = parseQuotaError(code, errBody)
                                if (quota != null || code == 403 || code == 401) {
                                    lastErr = RuntimeException("API key error ($model HTTP $code): $shortErr")
                                    break // try next API key
                                }
                                lastErr = RuntimeException("$model HTTP $code: $shortErr")
                                continue // try next model
                            }
                            val resp = conn.inputStream?.bufferedReader()?.use { it.readText() }.orEmpty()
                            val root = JSONObject(resp)
                            val cand = root.optJSONArray("candidates")?.optJSONObject(0)
                            val finishReason = cand?.optString("finishReason", "").orEmpty()
                            if (finishReason == "MAX_TOKENS") {
                                lastErr = RuntimeException("$model output truncated (MAX_TOKENS)")
                                continue
                            }
                            val partsArr = cand?.optJSONObject("content")?.optJSONArray("parts")
                            val outBuf = StringBuilder()
                            if (partsArr != null) {
                                for (idx in 0 until partsArr.length()) {
                                    val p = partsArr.optJSONObject(idx) ?: continue
                                    if (!p.optBoolean("thought", false)) {
                                        outBuf.append(p.optString("text", ""))
                                    }
                                }
                            }
                            val out = outBuf.toString().trim()
                            if (out.isBlank()) {
                                lastErr = RuntimeException("Empty response from $model")
                                continue
                            }
                            if (chunk.length >= 180 && out.length < (chunk.length * 0.35).toInt()) {
                                lastErr = RuntimeException("$model returned incomplete rewrite (${out.length}/${chunk.length} chars)")
                                continue
                            }
                            android.util.Log.i("GeminiRewrite", "Rewrote chunk using $model")
                            return out
                        } catch (t: Throwable) {
                            android.util.Log.w("GeminiRewrite", "$model failed: ${t.message}")
                            lastErr = t
                        } finally {
                            try { conn?.disconnect() } catch (_: Throwable) {}
                        }
                    }
                }
                throw lastErr ?: RuntimeException("AI Rewrite failed")
            }

            if (!fullDocument) {
                return@runCatching rewriteChunk(selectedText, contextBefore, contextAfter)
            }
            val chunks = splitForRewriteChunks(selectedText, 3200)
            val outputs = mutableListOf<String>()
            for (i in chunks.indices) {
                val c = chunks[i]
                val ctxB = if (i == 0) "" else outputs[i - 1].takeLast(450)
                val ctxA = if (i == chunks.lastIndex) "" else chunks[i + 1].take(250)
                outputs.add(rewriteChunk(c, ctxB, ctxA))
            }
            return@runCatching outputs.joinToString("\n\n")
        }
    }
}
