package com.faithpoovathingal.airecorder.data.audio

import android.content.Context
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.sqrt

/**
 * Acoustic voice quality & mic-distance analyzer (near / moderate / far).
 * Recommends OFFLINE (TinyASR) for crisp close-mic / studio / YouTube speech,
 * and ONLINE (Gemini) for distant room mics, noisy audio, or multi-speaker interviews.
 */
object VoiceQualityAnalyzer {

    enum class Distance(val label: String) {
        NEAR("Near · Close-mic"),
        MODERATE("Moderate distance"),
        FAR("Far · Room mic"),
    }

    enum class Recommendation {
        OFFLINE,
        ONLINE,
    }

    data class Report(
        val durationSampledSec: Float,
        val clarityScore: Int,
        val snrDb: Float,
        val speechLevelDb: Float,
        val dynamicRangeDb: Float,
        val speechRatioPct: Float,
        val hfRatio: Float,
        val clipPct: Float,
        val distance: Distance,
        val recommended: Recommendation,
        val badgeLabel: String,
        val reason: String,
    )

    fun analyze(context: Context, source: String, isYouTube: Boolean = false): Report? = runCatching {
        val durationMs = readDurationMs(context, source)
        val sampleMs = if (durationMs > 0) durationMs.coerceAtMost(60_000L) else 60_000L
        val pcm = AudioDecoder.decodeRange(context, source, 0L, sampleMs)
        if (pcm.frames < 1600) return@runCatching null

        // Downmix to mono & resample linearly to 16kHz
        val mono16k = toMono16k(pcm)
        analyzePcm(mono16k, 16000, isYouTube)
    }.getOrNull()

    private fun readDurationMs(context: Context, source: String): Long {
        val ex = MediaExtractor()
        return try {
            if (source.startsWith("content://")) ex.setDataSource(context, Uri.parse(source), null)
            else ex.setDataSource(source)
            for (i in 0 until ex.trackCount) {
                val fmt = ex.getTrackFormat(i)
                val mime = fmt.getString(MediaFormat.KEY_MIME) ?: continue
                if (mime.startsWith("audio/") && fmt.containsKey(MediaFormat.KEY_DURATION)) {
                    return fmt.getLong(MediaFormat.KEY_DURATION) / 1000L
                }
            }
            0L
        } catch (_: Throwable) {
            0L
        } finally {
            runCatching { ex.release() }
        }
    }

    private fun toMono16k(pcm: AudioDecoder.Pcm): FloatArray {
        val ch = pcm.channels.coerceAtLeast(1)
        val inFrames = pcm.frames
        val outLen = ((inFrames.toLong() * 16000L) / pcm.rate.coerceAtLeast(1)).toInt().coerceAtLeast(1)
        val out = FloatArray(outLen)
        val ratio = pcm.rate.toDouble() / 16000.0
        for (i in 0 until outLen) {
            val srcPos = (i * ratio).toInt().coerceIn(0, inFrames - 1)
            val base = srcPos * ch
            var sum = 0f
            for (c in 0 until ch) sum += pcm.samples[base + c]
            out[i] = sum / ch
        }
        return out
    }

    fun analyzePcm(samples: FloatArray, sampleRate: Int = 16000, isYouTube: Boolean = false): Report {
        val frameLen = (sampleRate * 0.03f).toInt().coerceAtLeast(1)
        val totalFrames = samples.size / frameLen
        if (totalFrames < 10) {
            return Report(
                durationSampledSec = samples.size.toFloat() / sampleRate,
                clarityScore = 50,
                snrDb = 0f,
                speechLevelDb = -40f,
                dynamicRangeDb = 0f,
                speechRatioPct = 0f,
                hfRatio = 0f,
                clipPct = 0f,
                distance = Distance.MODERATE,
                recommended = Recommendation.ONLINE,
                badgeLabel = "Online Recommended (Gemini)",
                reason = "Very short audio — Online Gemini recommended.",
            )
        }

        val dbs = FloatArray(totalFrames)
        val hfRatios = FloatArray(totalFrames)
        var clipped = 0

        for (f in 0 until totalFrames) {
            val start = f * frameLen
            var sumSq = 0.0
            var diffSq = 0.0
            var prev = samples[start]
            for (i in 0 until frameLen) {
                val s = samples[start + i]
                sumSq += s * s
                val d = s - prev
                diffSq += d * d
                prev = s
                if (abs(s) >= 0.985f) clipped++
            }
            val rms = sqrt(sumSq / frameLen)
            dbs[f] = if (rms > 1e-6) (20.0 * log10(rms)).toFloat() else -96f
            val diffRms = sqrt(diffSq / frameLen)
            hfRatios[f] = if (rms > 1e-4) (diffRms / rms).toFloat() else 0f
        }

        val sortedDb = dbs.sortedArray()
        val noiseFloorDb = percentile(sortedDb, 15)
        val p50 = percentile(sortedDb, 50)
        val p85 = percentile(sortedDb, 85)
        val snrDb = (p85 - noiseFloorDb).coerceAtLeast(0f)

        val activeThresh = (noiseFloorDb + 7.5f).coerceAtLeast(-50f)
        val activeDbList = ArrayList<Float>(totalFrames)
        var activeDbSum = 0.0
        var activeHfSum = 0.0
        for (i in 0 until totalFrames) {
            if (dbs[i] >= activeThresh) {
                activeDbList.add(dbs[i])
                activeDbSum += dbs[i]
                activeHfSum += hfRatios[i]
            }
        }
        val activeCount = activeDbList.size
        val speechRatio = activeCount.toFloat() / totalFrames
        val speechLevelDb = if (activeCount > 0) (activeDbSum / activeCount).toFloat() else p50
        val avgHf = if (activeCount > 0) (activeHfSum / activeCount).toFloat() else 0f
        val dynamicRangeDb = if (activeCount > 8) {
            val sAct = activeDbList.toFloatArray().apply { sort() }
            (percentile(sAct, 95) - percentile(sAct, 15)).coerceAtLeast(0f)
        } else 0f
        val clipPct = (clipped.toFloat() / samples.size.coerceAtLeast(1)) * 100f

        val distance = when {
            speechLevelDb >= -24f && snrDb >= 19f && avgHf >= 0.44f -> Distance.NEAR
            speechLevelDb < -29f || snrDb < 14f || avgHf < 0.34f -> Distance.FAR
            else -> Distance.MODERATE
        }

        val snrScore = ((snrDb - 6f) * 2.1f).coerceIn(0f, 45f)
        val levelScore = ((speechLevelDb + 40f) * 1.15f).coerceIn(0f, 25f)
        val hfScore = ((avgHf - 0.20f) * 58f).coerceIn(0f, 25f)
        val densityScore = if (speechRatio >= 0.25f) 5f else (speechRatio / 0.25f) * 5f
        val clipPenalty = (clipPct * 12f).coerceIn(0f, 18f)
        val clarityScore = (snrScore + levelScore + hfScore + densityScore - clipPenalty).toInt().coerceIn(0, 100)

        // YouTube studio/headset audio is typically crisp single-speaker; still require decent SNR/clarity
        val recommendOffline = if (isYouTube) {
            distance != Distance.FAR && clarityScore >= 60 && snrDb >= 15f && clipPct < 2.0f
        } else {
            distance == Distance.NEAR && clarityScore >= 68 && snrDb >= 18f && dynamicRangeDb <= 20f && clipPct < 1.5f
        }

        val recommended = if (recommendOffline) Recommendation.OFFLINE else Recommendation.ONLINE
        val reason = when {
            recommendOffline && isYouTube ->
                "Crisp YouTube speech (SNR ${snrDb.toInt()} dB · clarity $clarityScore/100) — Offline TinyASR is fast, accurate & free."
            recommendOffline ->
                "Crisp close-mic voice (SNR ${snrDb.toInt()} dB · clarity $clarityScore/100) — Offline TinyASR is fast, accurate & free."
            distance == Distance.FAR ->
                "Far / room-mic voice (SNR ${snrDb.toInt()} dB · ${speechLevelDb.toInt()} dBFS) — Online Gemini recommended so quiet speakers aren't missed."
            dynamicRangeDb > 20f ->
                "Wide speaker volume gap (${dynamicRangeDb.toInt()} dB) — Online Gemini recommended for multi-speaker interviews."
            else ->
                "Moderate clarity (SNR ${snrDb.toInt()} dB · clarity $clarityScore/100) — Online Gemini recommended for best punctuation & names."
        }

        return Report(
            durationSampledSec = samples.size.toFloat() / sampleRate,
            clarityScore = clarityScore,
            snrDb = snrDb,
            speechLevelDb = speechLevelDb,
            dynamicRangeDb = dynamicRangeDb,
            speechRatioPct = speechRatio * 100f,
            hfRatio = avgHf,
            clipPct = clipPct,
            distance = distance,
            recommended = recommended,
            badgeLabel = if (recommendOffline) "Offline Recommended (TinyASR)" else "Online Recommended (Gemini)",
            reason = reason,
        )
    }

    private fun percentile(sorted: FloatArray, pct: Int): Float {
        if (sorted.isEmpty()) return -90f
        val idx = ((pct / 100f) * sorted.size).toInt().coerceIn(0, sorted.lastIndex)
        return sorted[idx]
    }
}
