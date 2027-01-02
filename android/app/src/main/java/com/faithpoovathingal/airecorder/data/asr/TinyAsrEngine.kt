package com.faithpoovathingal.airecorder.data.asr

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.util.Log
import com.faithpoovathingal.airecorder.data.settings.AppLanguage
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.zip.GZIPInputStream
import org.json.JSONArray
import org.json.JSONObject

/**
 * On-device TinyASR INT4 Zipformer engine (~37 MiB gz per language pack, ~45× realtime).
 * Downloads only the pack matching the user's selected AppLanguage on first use and caches it.
 */
object TinyAsrEngine {

    private const val TAG = "TinyAsrEngine"
    private const val TINYASR_VERSION = 10
    private const val MODELS_BASE = "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/"
    private const val MODELS_JSON_URL = "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models.json"
    private const val VAD_GZ = "silero_vad.onnx.gz"
    private const val TPAR_GZ = "tinypar.tpar.gz"

    private val KNOWN_PACKS = mapOf(
        "ml" to "ta-te-kn-ml.tzf.gz",
        "ta" to "ta-te-kn-ml.tzf.gz",
        "te" to "ta-te-kn-ml.tzf.gz",
        "kn" to "ta-te-kn-ml.tzf.gz",
        "hi" to "hi-mr-ur.tzf.gz",
        "mr" to "hi-mr-ur.tzf.gz",
        "ur" to "hi-mr-ur.tzf.gz",
        "bn" to "gu-bn-pa-si-or-as.tzf.gz",
        "gu" to "gu-bn-pa-si-or-as.tzf.gz",
        "pa" to "gu-bn-pa-si-or-as.tzf.gz",
        "en" to "en-ru-uk.tzf.gz",
        "ru" to "en-ru-uk.tzf.gz",
        "fr" to "fr-de.tzf.gz",
        "de" to "fr-de.tzf.gz",
        "es" to "es-pt-it.tzf.gz",
        "pt" to "es-pt-it.tzf.gz",
        "it" to "es-pt-it.tzf.gz",
        "ja" to "ja.tzf.gz",
        "ko" to "ko.tzf.gz",
        "zh" to "zh.tzf.gz",
        "ar" to "ar.tzf.gz",
    )

    data class Output(val text: String, val segmentsJson: String, val wordCount: Int)

    private fun modelsDir(context: Context): File = File(context.filesDir, "tinyasr").apply { mkdirs() }

    private fun resolvePackUrl(langCode: String): Pair<String, String> {
        val code = langCode.lowercase().substringBefore('-').substringBefore('_')
        runCatching {
            val conn = (URL(MODELS_JSON_URL).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 10000
                setRequestProperty("User-Agent", "AI-Recorder-Android/1.1.9")
            }
            val arr = JSONArray(conn.inputStream.bufferedReader().use { it.readText() })
            conn.disconnect()
            var bestVer = -1
            var bestUrl: String? = null
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val ver = obj.optInt("version", 999)
                if (ver > TINYASR_VERSION) continue
                val langs = obj.optJSONArray("languages") ?: continue
                for (j in 0 until langs.length()) {
                    val l = langs.optString(j).lowercase().substringBefore('-').substringBefore('_')
                    if (l == code && ver > bestVer) {
                        bestVer = ver
                        bestUrl = obj.optString("model")
                    }
                }
            }
            if (!bestUrl.isNullOrBlank()) {
                return bestUrl to bestUrl.substringAfterLast('/').removeSuffix(".gz")
            }
        }
        val gz = KNOWN_PACKS[code] ?: KNOWN_PACKS.getValue("ml")
        return (MODELS_BASE + gz) to gz.removeSuffix(".gz")
    }

    private fun downloadAndGunzip(url: String, dest: File, label: String, onProgress: (String) -> Unit) {
        if (dest.exists() && dest.length() > 1024L) return
        val tmpGz = File(dest.parentFile, "${dest.name}.gz.tmp")
        val tmpOut = File(dest.parentFile, "${dest.name}.tmp")
        onProgress("Downloading $label…")
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            instanceFollowRedirects = true
            connectTimeout = 15000
            readTimeout = 60000
            setRequestProperty("User-Agent", "AI-Recorder-Android/1.1.9")
        }
        try {
            val code = conn.responseCode
            if (code !in 200..299) throw IllegalStateException("HTTP $code downloading $label")
            val total = conn.contentLengthLong
            var got = 0L
            var lastPct = -1
            BufferedInputStream(conn.inputStream).use { inp ->
                BufferedOutputStream(FileOutputStream(tmpGz)).use { out ->
                    val buf = ByteArray(16 * 1024)
                    while (true) {
                        val n = inp.read(buf)
                        if (n <= 0) break
                        out.write(buf, 0, n)
                        got += n
                        if (total > 0) {
                            val pct = ((got * 100L) / total).toInt()
                            if (pct != lastPct && (pct % 5 == 0 || pct == 100)) {
                                lastPct = pct
                                onProgress("Downloading $label… $pct%")
                            }
                        }
                    }
                }
            }
        } finally {
            conn.disconnect()
        }
        onProgress("Unpacking $label…")
        GZIPInputStream(BufferedInputStream(tmpGz.inputStream())).use { gz ->
            BufferedOutputStream(FileOutputStream(tmpOut)).use { out ->
                gz.copyTo(out, 32 * 1024)
            }
        }
        tmpGz.delete()
        if (dest.exists()) dest.delete()
        tmpOut.renameTo(dest)
    }

    /** Stream-decode any audio file/URI into raw 16kHz mono float32 little-endian PCM on disk (low RAM). */
    private fun decodeToRaw16kFloat(context: Context, source: String, outPcm: File, onProgress: (String) -> Unit) {
        onProgress("Preparing audio for TinyASR (16kHz mono)…")
        val ex = MediaExtractor()
        if (source.startsWith("content://")) ex.setDataSource(context, Uri.parse(source), null)
        else ex.setDataSource(source)
        var codec: MediaCodec? = null
        val fos = BufferedOutputStream(FileOutputStream(outPcm), 32 * 1024)
        val bb = ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN)
        try {
            val trackIdx = (0 until ex.trackCount).firstOrNull {
                ex.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
            } ?: throw IllegalStateException("No audio track found")
            ex.selectTrack(trackIdx)
            val fmt = ex.getTrackFormat(trackIdx)
            var rate = fmt.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            var channels = fmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            codec = MediaCodec.createDecoderByType(fmt.getString(MediaFormat.KEY_MIME)!!)
            codec.configure(fmt, null, null, 0)
            codec.start()

            val info = MediaCodec.BufferInfo()
            var inputDone = false
            var outputDone = false
            var phase = 0.0
            var step = rate.toDouble() / 16000.0
            var frameAcc = 0
            val outChunk = ByteBuffer.allocate(16 * 1024).order(ByteOrder.LITTLE_ENDIAN)

            while (!outputDone) {
                if (!inputDone) {
                    val inIdx = codec.dequeueInputBuffer(10_000)
                    if (inIdx >= 0) {
                        val size = ex.readSampleData(codec.getInputBuffer(inIdx)!!, 0)
                        if (size < 0) {
                            codec.queueInputBuffer(inIdx, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                            inputDone = true
                        } else {
                            codec.queueInputBuffer(inIdx, 0, size, ex.sampleTime, 0)
                            ex.advance()
                        }
                    }
                }
                val outIdx = codec.dequeueOutputBuffer(info, 10_000)
                if (outIdx >= 0) {
                    if (info.size > 0) {
                        val buf = codec.getOutputBuffer(outIdx)!!
                        buf.position(info.offset)
                        buf.limit(info.offset + info.size)
                        val shorts = buf.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
                        val ch = channels.coerceAtLeast(1)
                        val frames = shorts.remaining() / ch
                        for (f in 0 until frames) {
                            var sum = 0f
                            for (c in 0 until ch) sum += shorts.get(f * ch + c) / 32768f
                            val mono = sum / ch
                            val fIdx = frameAcc + f
                            while (phase <= fIdx) {
                                if (outChunk.remaining() < 4) {
                                    fos.write(outChunk.array(), 0, outChunk.position())
                                    outChunk.clear()
                                }
                                outChunk.putFloat(mono)
                                phase += step
                            }
                        }
                        frameAcc += frames
                    }
                    codec.releaseOutputBuffer(outIdx, false)
                    if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
                } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    rate = codec.outputFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                    channels = codec.outputFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                    step = rate.toDouble() / 16000.0
                }
            }
            if (outChunk.position() > 0) fos.write(outChunk.array(), 0, outChunk.position())
            fos.flush()
            // silence unused warning
            bb.clear()
        } finally {
            runCatching { fos.close() }
            runCatching { codec?.stop(); codec?.release() }
            runCatching { ex.release() }
        }
    }

    private fun parseOutputJson(rawJson: String, speakerLabel: String): Output {
        val chunks = JSONArray(rawJson.ifBlank { "[]" })
        val words = ArrayList<JSONObject>()
        for (i in 0 until chunks.length()) {
            val item = chunks.opt(i)
            when (item) {
                is JSONArray -> for (j in 0 until item.length()) item.optJSONObject(j)?.let(words::add)
                is JSONObject -> words.add(item)
            }
        }
        val textBuf = StringBuilder()
        val segs = JSONArray()
        val segBuf = StringBuilder()
        var segStart: Double? = null
        var segEnd = 0.0
        var segWordCount = 0
        var totalWords = 0

        fun flushSeg() {
            val s = segBuf.toString().trim()
            if (s.isNotEmpty()) {
                segs.put(JSONObject().apply {
                    put("start", segStart ?: 0.0)
                    put("end", segEnd)
                    put("speaker", speakerLabel)
                    put("text", s)
                })
            }
            segBuf.setLength(0)
            segStart = null
            segEnd = 0.0
            segWordCount = 0
        }

        for (w in words) {
            val txt = w.optString("text", "")
            val join = w.optBoolean("join", false)
            if (txt == "\n" || txt == "\n\n") {
                textBuf.append(txt)
                flushSeg()
                continue
            }
            if (txt.isEmpty()) continue
            totalWords++
            if (textBuf.isNotEmpty() && !textBuf.endsWith("\n") && !join) textBuf.append(' ')
            textBuf.append(txt)

            if (segBuf.isNotEmpty() && !join) segBuf.append(' ')
            segBuf.append(txt)
            if (w.has("start") && segStart == null) segStart = w.optDouble("start", 0.0)
            if (w.has("end")) segEnd = maxOf(segEnd, w.optDouble("end", 0.0))
            segWordCount++

            val lastCh = txt.lastOrNull()
            if ((lastCh != null && lastCh in charArrayOf('.', '?', '!', '।') && segWordCount >= 16) || segWordCount >= 52) {
                flushSeg()
            }
        }
        flushSeg()
        return Output(
            text = textBuf.toString().replace(Regex("\n{3,}"), "\n\n").trim(),
            segmentsJson = segs.toString(),
            wordCount = totalWords,
        )
    }

    fun transcribe(
        context: Context,
        source: String,
        language: AppLanguage,
        contextTitle: String,
        onProgress: (String) -> Unit,
    ): Result<Output> = runCatching {
        val dir = modelsDir(context)
        val langCode = language.code.lowercase().substringBefore('-').substringBefore('_')
        val knownGz = KNOWN_PACKS[langCode]
        var modelFile = knownGz?.let { File(dir, it.removeSuffix(".gz")) }
        if (modelFile == null || !modelFile.exists() || modelFile.length() < 1024L) {
            val (url, filename) = resolvePackUrl(langCode)
            modelFile = File(dir, filename)
            downloadAndGunzip(url, modelFile, "TinyASR ($langCode)", onProgress)
        }
        val vadFile = File(dir, "silero_vad.onnx")
        if (!vadFile.exists()) downloadAndGunzip(MODELS_BASE + VAD_GZ, vadFile, "Silero VAD", onProgress)
        val tparFile = File(dir, "tinypar.tpar")
        if (!tparFile.exists()) runCatching { downloadAndGunzip(MODELS_BASE + TPAR_GZ, tparFile, "tinypar", onProgress) }

        val pcmFile = File(context.cacheDir, "tinyasr_${System.currentTimeMillis()}.f32")
        try {
            decodeToRaw16kFloat(context, source, pcmFile, onProgress)
            onProgress("Transcribing offline with TinyASR ($langCode)…")
            val threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 4)
            val json = TinyAsrNative.transcribePcmFile(
                modelPath = modelFile.absolutePath,
                vadPath = vadFile.absolutePath,
                paraPath = if (tparFile.exists()) tparFile.absolutePath else "",
                pcmPath = pcmFile.absolutePath,
                lang = langCode,
                contextTitle = contextTitle,
                beam = 4,
                threads = threads,
            )
            val out = parseOutputJson(json, "${language.speakerLabel} 1")
            if (out.text.isBlank()) throw IllegalStateException("No speech detected by TinyASR")
            Log.i(TAG, "TinyASR completed: ${out.wordCount} words")
            out
        } finally {
            pcmFile.delete()
        }
    }
}
