package com.faithpoovathingal.airecorder.data.gemini

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.util.Base64
import android.util.Log
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

/**
 * Malayalam Book / Photo / PDF OCR engine matching the Desktop Companion's ocr-engine.js.
 * Uses Gemini vision with multi-key and multi-model fallback.
 */
object GeminiOcrEngine {

    private const val TAG = "GeminiOCR"
    private const val MAX_IMAGE_DIM = 2200
    private const val JPEG_QUALITY = 88
    private const val INLINE_PDF_LIMIT_BYTES = 12L * 1024L * 1024L

    private val OCR_MODELS = listOf(
        "gemini-3.6-flash",
        "gemini-3.8-flash",
        "gemini-3-flash-preview",
        "gemini-flash-latest",
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
    )

    private fun buildOcrPrompt(lang: com.faithpoovathingal.airecorder.data.settings.AppLanguage): String =
        """You are an expert ${lang.name} OCR engine for printed books, manuscripts, and scanned documents.
Extract ALL readable text from this page into clean, accurate ${lang.name}.
Strict Rules:
1. Output ONLY the extracted text—no commentary, no markdown code fences, no page numbers or running book headers/footers.
2. Preserve natural paragraph breaks. Join words that were split across lines with a hyphen.
3. Preserve English proper nouns, dates, and numbers accurately.
4. Do NOT summarize, translate, or skip any sentence.
5. ${lang.scriptRule}"""

    suspend fun extractFromImages(
        context: Context,
        imageUris: List<Uri>,
        apiKeys: List<String>,
        language: com.faithpoovathingal.airecorder.data.settings.AppLanguage = com.faithpoovathingal.airecorder.data.settings.AppLanguage.MALAYALAM,
        onProgress: (String) -> Unit = {},
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val keys = apiKeys.map { it.trim() }.filter { it.isNotBlank() }.distinct()
            if (keys.isEmpty()) error("No Gemini API key configured. Add one in Settings.")
            if (imageUris.isEmpty()) error("Please add at least one image first.")

            val prompt = buildOcrPrompt(language)
            val pages = mutableListOf<String>()
            imageUris.forEachIndexed { idx, uri ->
                onProgress("Scanning page ${idx + 1} of ${imageUris.size}…")
                val b64 = encodeResizedJpegBase64(context, uri)
                    ?: error("Could not read image ${idx + 1}")
                val parts = JSONArray()
                    .put(
                        JSONObject().put(
                            "inline_data",
                            JSONObject().put("mime_type", "image/jpeg").put("data", b64),
                        ),
                    )
                    .put(JSONObject().put("text", prompt))
                val pageText = runWithFallback(keys, parts, onProgress)
                if (pageText.isNotBlank()) pages.add(pageText.trim())
            }
            val combined = pages.joinToString("\n\n").trim()
            if (combined.isBlank()) error("No readable text found in the selected images.")
            combined
        }
    }

    suspend fun extractFromPdf(
        context: Context,
        pdfUri: Uri,
        apiKeys: List<String>,
        language: com.faithpoovathingal.airecorder.data.settings.AppLanguage = com.faithpoovathingal.airecorder.data.settings.AppLanguage.MALAYALAM,
        onProgress: (String) -> Unit = {},
    ): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val keys = apiKeys.map { it.trim() }.filter { it.isNotBlank() }.distinct()
            if (keys.isEmpty()) error("No Gemini API key configured. Add one in Settings.")

            val tmpPdf = File(context.cacheDir, "ocr_input_${System.currentTimeMillis()}.pdf")
            try {
                context.contentResolver.openInputStream(pdfUri)?.use { input ->
                    tmpPdf.outputStream().use { out -> input.copyTo(out) }
                } ?: error("Could not open selected PDF file.")

                val size = tmpPdf.length()
                if (size == 0L) error("Selected PDF file is empty.")
                val pdfPrompt = "${buildOcrPrompt(language)}\nExtract text from ALL pages of this PDF document in order."

                val out = if (size < INLINE_PDF_LIMIT_BYTES) {
                    onProgress("Reading PDF (${"%.1f".format(size / 1048576.0)} MB) with ${language.name} OCR…")
                    val b64 = Base64.encodeToString(tmpPdf.readBytes(), Base64.NO_WRAP)
                    val parts = JSONArray()
                        .put(
                            JSONObject().put(
                                "inline_data",
                                JSONObject().put("mime_type", "application/pdf").put("data", b64),
                            ),
                        )
                        .put(JSONObject().put("text", pdfPrompt))
                    runWithFallback(keys, parts, onProgress)
                } else {
                    var lastErr: Throwable? = null
                    var result: String? = null
                    for ((kIdx, key) in keys.withIndex()) {
                        var uploadedName: String? = null
                        try {
                            onProgress("Uploading PDF (${"%.1f".format(size / 1048576.0)} MB)${if (keys.size > 1) " [Key ${kIdx + 1}/${keys.size}]" else ""}…")
                            val (uUri, uName) = uploadPdfFile(tmpPdf, key)
                            uploadedName = uName
                            onProgress("Extracting Malayalam text from PDF…")
                            val parts = JSONArray()
                                .put(
                                    JSONObject().put(
                                        "file_data",
                                        JSONObject().put("mime_type", "application/pdf").put("file_uri", uUri),
                                    ),
                                )
                                .put(JSONObject().put("text", pdfPrompt))
                            result = callModelsForKey(key, parts)
                            if (!result.isNullOrBlank()) break
                        } catch (t: Throwable) {
                            Log.w(TAG, "PDF OCR key ${kIdx + 1} failed: ${t.message}")
                            lastErr = t
                        } finally {
                            if (!uploadedName.isNullOrBlank()) {
                                runCatching { deleteRemoteFile(uploadedName, key) }
                            }
                        }
                    }
                    result ?: throw (lastErr ?: RuntimeException("PDF OCR failed"))
                }

                if (out.isBlank()) error("No readable text found in the selected PDF.")
                out.trim()
            } finally {
                tmpPdf.delete()
            }
        }
    }

    private fun runWithFallback(
        keys: List<String>,
        parts: JSONArray,
        onProgress: (String) -> Unit,
    ): String {
        var lastErr: Throwable? = null
        for ((kIdx, key) in keys.withIndex()) {
            try {
                if (kIdx > 0) onProgress("Retrying with backup API key (${kIdx + 1}/${keys.size})…")
                return callModelsForKey(key, parts)
            } catch (t: Throwable) {
                lastErr = t
            }
        }
        throw lastErr ?: RuntimeException("OCR failed on all configured keys")
    }

    private fun callModelsForKey(apiKey: String, parts: JSONArray): String {
        val payload = JSONObject().apply {
            put("contents", JSONArray().put(JSONObject().put("parts", parts)))
            put(
                "generationConfig",
                JSONObject().apply {
                    put("temperature", 0.1)
                    put("maxOutputTokens", 16384)
                },
            )
        }.toString()

        var lastErr: Throwable? = null
        for (model in OCR_MODELS) {
            var conn: HttpURLConnection? = null
            try {
                val url = "https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent?key=$apiKey"
                conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    doOutput = true
                    connectTimeout = 20000
                    readTimeout = 120000
                    setRequestProperty("Content-Type", "application/json")
                }
                conn.outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
                val code = conn.responseCode
                if (code !in 200..299) {
                    val errBody = conn.errorStream?.bufferedReader()?.use { it.readText() }.orEmpty()
                    val shortErr = runCatching {
                        JSONObject(errBody).optJSONObject("error")?.optString("message", "").orEmpty()
                    }.getOrDefault("").ifBlank { errBody.take(180) }
                    Log.w(TAG, "$model HTTP $code: $shortErr")
                    lastErr = RuntimeException("$model HTTP $code: $shortErr")
                    if (code == 429 || code == 403 || code == 401 || errBody.contains("RESOURCE_EXHAUSTED", true)) {
                        throw lastErr // switch to next key immediately
                    }
                    continue
                }
                val resp = conn.inputStream.bufferedReader().use { it.readText() }
                val root = JSONObject(resp)
                val out = root.optJSONArray("candidates")
                    ?.optJSONObject(0)
                    ?.optJSONObject("content")
                    ?.optJSONArray("parts")
                    ?.optJSONObject(0)
                    ?.optString("text", "")
                    ?.trim()
                    .orEmpty()
                if (out.isBlank()) {
                    lastErr = RuntimeException("Empty OCR response from $model")
                    continue
                }
                Log.i(TAG, "OCR succeeded with $model (${out.length} chars)")
                return out
            } catch (t: Throwable) {
                lastErr = t
                if (t.message?.contains("HTTP 429") == true || t.message?.contains("HTTP 403") == true || t.message?.contains("HTTP 401") == true) {
                    throw t
                }
            } finally {
                try { conn?.disconnect() } catch (_: Throwable) {}
            }
        }
        throw lastErr ?: RuntimeException("OCR failed across all models")
    }

    private fun encodeResizedJpegBase64(context: Context, uri: Uri): String? {
        val rawBytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.size, bounds)
        var sample = 1
        while (maxOf(bounds.outWidth, bounds.outHeight) / sample > MAX_IMAGE_DIM * 2) {
            sample *= 2
        }
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        val decoded = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.size, opts) ?: return null

        val maxSide = maxOf(decoded.width, decoded.height)
        val scaled = if (maxSide > MAX_IMAGE_DIM) {
            val ratio = MAX_IMAGE_DIM.toFloat() / maxSide.toFloat()
            val w = (decoded.width * ratio).toInt().coerceAtLeast(1)
            val h = (decoded.height * ratio).toInt().coerceAtLeast(1)
            Bitmap.createScaledBitmap(decoded, w, h, true).also {
                if (it !== decoded) decoded.recycle()
            }
        } else {
            decoded
        }

        // Apply basic EXIF orientation if present
        val rotated = runCatching {
            val exif = android.media.ExifInterface(rawBytes.inputStream())
            val deg = when (exif.getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION, android.media.ExifInterface.ORIENTATION_NORMAL)) {
                android.media.ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                android.media.ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                android.media.ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
            if (deg != 0f) {
                val m = Matrix().apply { postRotate(deg) }
                Bitmap.createBitmap(scaled, 0, 0, scaled.width, scaled.height, m, true).also {
                    if (it !== scaled) scaled.recycle()
                }
            } else scaled
        }.getOrDefault(scaled)

        val baos = ByteArrayOutputStream()
        rotated.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, baos)
        rotated.recycle()
        return Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
    }

    private fun uploadPdfFile(file: File, apiKey: String): Pair<String, String> {
        val url = "https://generativelanguage.googleapis.com/upload/v1beta/files?key=$apiKey"
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 30000
            readTimeout = 180000
            setRequestProperty("X-Goog-Upload-Protocol", "raw")
            setRequestProperty("X-Goog-Upload-Header-Content-Type", "application/pdf")
            setRequestProperty("Content-Type", "application/pdf")
            setFixedLengthStreamingMode(file.length())
        }
        FileInputStream(file).use { input -> conn.outputStream.use { out -> input.copyTo(out) } }
        val code = conn.responseCode
        val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
            ?.bufferedReader()?.use { it.readText() }.orEmpty()
        conn.disconnect()
        if (code !in 200..299) error("PDF upload HTTP $code: ${body.take(180)}")
        val obj = JSONObject(body).optJSONObject("file") ?: JSONObject(body)
        val uri = obj.optString("uri", "")
        val name = obj.optString("name", "")
        if (uri.isBlank()) error("Missing uploaded PDF URI")
        return Pair(uri, name)
    }

    private fun deleteRemoteFile(name: String, apiKey: String) {
        val url = "https://generativelanguage.googleapis.com/v1beta/$name?key=$apiKey"
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "DELETE"
            connectTimeout = 10000
            readTimeout = 10000
        }
        conn.responseCode
        conn.disconnect()
    }
}
