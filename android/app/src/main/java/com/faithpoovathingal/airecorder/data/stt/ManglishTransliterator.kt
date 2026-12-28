package com.faithpoovathingal.airecorder.data.stt

import android.util.Log
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray

/**
 * Phonetic Manglish -> Malayalam transliteration helper using Google Input Tools,
 * matching the Desktop Companion's Manglish keyboard behavior with in-memory caching.
 */
object ManglishTransliterator {

    private const val TAG = "Manglish"
    private val cache = ConcurrentHashMap<String, List<String>>()

    fun getCached(word: String, itc: String = "ml-t-i0-und"): List<String>? =
        cache["$itc|${word.trim().lowercase()}"]

    suspend fun suggest(word: String, itc: String = "ml-t-i0-und"): List<String> = withContext(Dispatchers.IO) {
        val clean = word.trim()
        if (itc.isBlank() || clean.isEmpty() || !clean.all { it.isLetter() && it.code < 128 }) {
            return@withContext emptyList()
        }
        val key = "$itc|${clean.lowercase()}"
        cache[key]?.let { return@withContext it }

        val suggestions = runCatching {
            val url = URL(
                "https://inputtools.google.com/request?text=${URLEncoder.encode(clean, "UTF-8")}" +
                    "&itc=${URLEncoder.encode(itc, "UTF-8")}&num=5&cp=0&cs=1&ie=utf-8&oe=utf-8&app=airecorder"
            )
            val conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = 4000
                readTimeout = 4000
                setRequestProperty("User-Agent", "Mozilla/5.0 AIRecorder-Android")
            }
            val code = conn.responseCode
            if (code !in 200..299) {
                Log.w(TAG, "inputtools HTTP $code for '$clean'")
                conn.disconnect()
                return@runCatching emptyList()
            }
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            conn.disconnect()

            val root = JSONArray(body)
            if (root.optString(0) != "SUCCESS") return@runCatching emptyList()
            val firstEntry = root.optJSONArray(1)?.optJSONArray(0) ?: return@runCatching emptyList()
            val candidates = firstEntry.optJSONArray(1) ?: return@runCatching emptyList()
            buildList {
                for (i in 0 until candidates.length()) {
                    val c = candidates.optString(i).trim()
                    if (c.isNotEmpty() && c !in this) add(c)
                }
            }
        }.onFailure { err ->
            Log.w(TAG, "Transliteration failed for '$clean': ${err.message}")
        }.getOrDefault(emptyList())

        if (suggestions.isNotEmpty()) {
            if (cache.size > 400) cache.clear()
            cache[key] = suggestions
        }
        suggestions
    }
}
