package com.faithpoovathingal.airecorder.data.stt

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

    private val cache = ConcurrentHashMap<String, List<String>>()

    suspend fun suggest(word: String): List<String> = withContext(Dispatchers.IO) {
        val clean = word.trim()
        if (clean.isEmpty() || !clean.all { it.isLetter() && it.code < 128 }) {
            return@withContext emptyList()
        }
        val key = clean.lowercase()
        cache[key]?.let { return@withContext it }

        val suggestions = runCatching {
            val url = URL(
                "https://inputtools.google.com/request?text=${URLEncoder.encode(clean, "UTF-8")}" +
                    "&itc=ml-t-i0-und&num=5&cp=0&cs=1&ie=utf-8&oe=utf-8&app=airecorder"
            )
            val conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = 3000
                readTimeout = 3000
                setRequestProperty("User-Agent", "AIRecorder-Android")
            }
            if (conn.responseCode !in 200..299) return@runCatching emptyList()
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
        }.getOrDefault(emptyList())

        if (suggestions.isNotEmpty()) {
            if (cache.size > 400) cache.clear()
            cache[key] = suggestions
        }
        suggestions
    }
}
