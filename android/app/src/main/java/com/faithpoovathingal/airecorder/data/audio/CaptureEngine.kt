package com.faithpoovathingal.airecorder.data.audio

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.AutomaticGainControl
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.util.Log
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Noise-resilient dual-stream capture engine.
 *
 * Stream 1 (Master): MediaCodec AAC encoder fed from the raw 44.1kHz stereo mic PCM
 *                    → archival-quality .m4a for playback / Gemini upload.
 * Stream 2 (ASR):    Downmixed to 16kHz mono → WebRTC-style NS + AGC + high-pass →
 *                    Silero-VAD-style energy VAD → speech segment timestamps + PCM buffer
 *                    for the live SpeechRecognizer wrapper.
 *
 * All processing runs on a dedicated AudioRecord read thread; zero compute on the server.
 */
class CaptureEngine(
    private val context: Context,
    private val outputFile: File,
    private val distanceMode: DistanceMode = DistanceMode.NORMAL,
    private val onSpeechSegment: ((startMs: Long, endMs: Long) -> Unit)? = null,
    private val onAmplitude: ((Int) -> Unit)? = null,
    private val onSilenceWarning: ((Boolean) -> Unit)? = null,
    private val onError: ((String) -> Unit)? = null,
) {
    enum class DistanceMode(val agcTargetDb: Int, val highPassHz: Int, val label: String) {
        NORMAL(6, 80, "Normal"),
        FAR_FIELD(15, 110, "Far-Field Boost"),
    }

    companion object {
        private const val TAG = "CaptureEngine"
        // Master stream
        private const val MASTER_SAMPLE_RATE = 44100
        private const val MASTER_CHANNELS = 1
        // ASR stream
        private const val ASR_SAMPLE_RATE = 16000
        // VAD
        private const val VAD_FRAME_MS = 30
        private const val VAD_SILENCE_FRAMES_TO_END = 25   // ~750ms of silence ends a segment
        private const val VAD_ENERGY_THRESHOLD_FAR = 350   // lower threshold for far-field
        private const val VAD_ENERGY_THRESHOLD_NORMAL = 700
    }

    private val running = AtomicBoolean(false)
    @Volatile private var paused = false
    private var recordThread: Thread? = null
    private var audioRecord: AudioRecord? = null
    private var codec: MediaCodec? = null
    private var muxer: MediaMuxer? = null
    private var aec: AcousticEchoCanceler? = null
    private var agc: AutomaticGainControl? = null
    private var ns: NoiseSuppressor? = null

    fun setPaused(value: Boolean) { paused = value }
    @Volatile var peakLevelOverall: Int = 0
        private set

    // ASR stream consumers (live STT wrapper reads from here)
    @Volatile var asrBufferListener: ((ShortArray, Int, Long) -> Unit)? = null

    // VAD state
    private var speechStarted = false
    private var speechStartRealtime = 0L
    private var silenceFrameCount = 0
    private val speechSegments = mutableListOf<Pair<Long, Long>>()

    val isRunning: Boolean get() = running.get()
    val getSpeechSegments: List<Pair<Long, Long>> get() = speechSegments.toList()

    @SuppressLint("MissingPermission")
    fun start(): Boolean {
        if (running.get()) return true
        return try {
            val minBuf = AudioRecord.getMinBufferSize(
                MASTER_SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            audioRecord = AudioRecord(
                android.media.MediaRecorder.AudioSource.MIC,
                MASTER_SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                max(minBuf, 8192),
            )
            if (audioRecord?.state != AudioRecord.STATE_INITIALIZED) {
                throw IllegalStateException("Microphone failed to initialize (check permission or host mic)")
            }
            peakLevelOverall = 0
            paused = false

            // Hardware effects (best-effort; device-dependent)
            audioRecord?.audioSessionId?.let { sid ->
                if (NoiseSuppressor.isAvailable()) ns = NoiseSuppressor.create(sid).apply { enabled = true }
                if (AutomaticGainControl.isAvailable()) agc = AutomaticGainControl.create(sid).apply { enabled = true }
                if (AcousticEchoCanceler.isAvailable()) aec = AcousticEchoCanceler.create(sid).apply { enabled = true }
            }

            // AAC encoder + muxer for master file
            muxer = MediaMuxer(outputFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            val format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, MASTER_SAMPLE_RATE, MASTER_CHANNELS).apply {
                setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
                setInteger(MediaFormat.KEY_BIT_RATE, 128_000)
                setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384)
            }
            codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC).apply {
                configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
                start()
            }

            audioRecord?.startRecording()
            running.set(true)

            recordThread = Thread({ captureLoop() }, "CaptureEngine").apply {
                priority = Thread.MAX_PRIORITY
                start()
            }
            true
        } catch (t: Throwable) {
            Log.e(TAG, "start failed", t)
            onError?.invoke("Capture start failed: ${t.message}")
            stop()
            false
        }
    }

    private fun captureLoop() {
        val masterBuf = ShortArray(4096)
        val asrResampled = ShortArray(4096 * ASR_SAMPLE_RATE / MASTER_SAMPLE_RATE + 1)
        val info = MediaCodec.BufferInfo()
        var muxerTrack = -1
        var muxerStarted = false
        var totalSamples = 0L

        // Simple linear resample 44.1k -> 16k
        val ratio = MASTER_SAMPLE_RATE.toDouble() / ASR_SAMPLE_RATE
        var resamplePos = 0.0

        // High-pass filter state (1st order IIR)
        var hpPrevIn = 0.0
        var hpPrevOut = 0.0
        val dt = 1.0 / ASR_SAMPLE_RATE
        val rc = 1.0 / (2 * Math.PI * distanceMode.highPassHz)
        val alpha = rc / (rc + dt)

        // AGC state
        var runningGain = 1.0
        val targetRms = if (distanceMode == DistanceMode.FAR_FIELD) 8000.0 else 5000.0

        // VAD state
        val vadThreshold = if (distanceMode == DistanceMode.FAR_FIELD)
            VAD_ENERGY_THRESHOLD_FAR else VAD_ENERGY_THRESHOLD_NORMAL
        val vadFrameSamples = ASR_SAMPLE_RATE * VAD_FRAME_MS / 1000
        var vadFrameCount = 0
        var vadEnergyAcc = 0.0
        var silentSamplesSinceCheck = 0L
        var silenceWarningActive = false

        try {
            while (running.get()) {
                val n = audioRecord?.read(masterBuf, 0, masterBuf.size) ?: break
                if (n <= 0) continue
                if (paused) continue
                totalSamples += n

                // ---- Feed master AAC encoder ----
                val inIdx = codec?.dequeueInputBuffer(10000) ?: break
                if (inIdx >= 0) {
                    val inBuf = codec!!.getInputBuffer(inIdx)!!
                    inBuf.clear()
                    for (i in 0 until n) inBuf.putShort(masterBuf[i])
                    val presentationUs = totalSamples * 1_000_000L / MASTER_SAMPLE_RATE
                    codec!!.queueInputBuffer(inIdx, 0, n * 2, presentationUs, 0)
                }
                var outIdx = codec?.dequeueOutputBuffer(info, 10000) ?: break
                while (outIdx >= 0 || outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                        muxerTrack = muxer!!.addTrack(codec!!.outputFormat)
                        muxer!!.start()
                        muxerStarted = true
                    } else if (outIdx >= 0) {
                        val outBuf = codec!!.getOutputBuffer(outIdx)!!
                        if (info.size > 0 && muxerStarted) {
                            muxer!!.writeSampleData(muxerTrack, outBuf, info)
                        }
                        codec!!.releaseOutputBuffer(outIdx, false)
                    }
                    outIdx = codec?.dequeueOutputBuffer(info, 0) ?: break
                }

                // ---- Downsample to 16k for ASR stream ----
                var asrIdx = 0
                while (resamplePos < n) {
                    asrResampled[asrIdx++] = masterBuf[min(n - 1, resamplePos.toInt())]
                    resamplePos += ratio
                }
                resamplePos -= n
                val asrCount = asrIdx
                if (asrCount == 0) continue

                // ---- High-pass filter (rumble cut) ----
                for (i in 0 until asrCount) {
                    val x = asrResampled[i].toDouble()
                    val y = alpha * (hpPrevOut + x - hpPrevIn)
                    hpPrevIn = x
                    hpPrevOut = y
                    asrResampled[i] = y.toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
                }

                // ---- Software AGC (adaptive gain toward target RMS) ----
                var sumSquares = 0.0
                for (i in 0 until asrCount) sumSquares += asrResampled[i].toDouble() * asrResampled[i]
                val rms = sqrt(sumSquares / asrCount)
                if (rms > 50) {  // don't boost pure silence
                    val needed = targetRms / max(rms, 1.0)
                    val desiredGain = runningGain * 0.7 + min(needed, 20.0) * 0.3  // smooth
                    runningGain = desiredGain.coerceIn(1.0, 25.0)
                }
                for (i in 0 until asrCount) {
                    asrResampled[i] = (asrResampled[i] * runningGain)
                        .toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
                }

                // ---- Notify ASR listener (live STT wrapper) ----
                asrBufferListener?.invoke(asrResampled, asrCount, totalSamples * 1000L / MASTER_SAMPLE_RATE)

                // ---- Energy VAD (Silero-style framing) ----
                for (i in 0 until asrCount) {
                    vadEnergyAcc += asrResampled[i].toDouble() * asrResampled[i]
                    vadFrameCount++
                    if (vadFrameCount >= vadFrameSamples) {
                        val frameRms = sqrt(vadEnergyAcc / vadFrameCount)
                        vadEnergyAcc = 0.0
                        vadFrameCount = 0
                        val isSpeech = frameRms > vadThreshold

                        if (isSpeech && !speechStarted) {
                            speechStarted = true
                            silenceFrameCount = 0
                            speechStartRealtime = System.currentTimeMillis() - (totalSamples * 1000L / MASTER_SAMPLE_RATE)
                        } else if (!isSpeech && speechStarted) {
                            silenceFrameCount++
                            if (silenceFrameCount >= VAD_SILENCE_FRAMES_TO_END) {
                                val endMs = System.currentTimeMillis() - (totalSamples * 1000L / MASTER_SAMPLE_RATE)
                                speechSegments.add(Pair(speechStartRealtime, endMs))
                                onSpeechSegment?.invoke(speechStartRealtime, endMs)
                                speechStarted = false
                                silenceFrameCount = 0
                            }
                        } else if (isSpeech) {
                            silenceFrameCount = 0
                        }
                    }
                }

                // Amplitude for UI waveform & silent-mic warning (e.g., muted headset / emulator without host mic)
                var peak = 0
                for (i in 0 until n) peak = max(peak, abs(masterBuf[i].toInt()))
                if (peak > peakLevelOverall) peakLevelOverall = peak
                onAmplitude?.invoke(peak)
                if (peak < 40) {
                    silentSamplesSinceCheck += n
                    if (silentSamplesSinceCheck >= MASTER_SAMPLE_RATE * 3L && !silenceWarningActive) {
                        silenceWarningActive = true
                        onSilenceWarning?.invoke(true)
                    }
                } else {
                    silentSamplesSinceCheck = 0L
                    if (silenceWarningActive) {
                        silenceWarningActive = false
                        onSilenceWarning?.invoke(false)
                    }
                }
            }

            // Close any open VAD segment at stop
            if (speechStarted) {
                speechSegments.add(Pair(speechStartRealtime, System.currentTimeMillis()))
                onSpeechSegment?.invoke(speechStartRealtime, System.currentTimeMillis())
            }
        } catch (t: Throwable) {
            Log.e(TAG, "capture loop error", t)
            onError?.invoke("Capture error: ${t.message}")
        }
    }

    fun stop(): File? {
        if (!running.getAndSet(false)) return outputFile.takeIf { it.exists() }
        try {
            audioRecord?.stop()
        } catch (_: Throwable) {}
        try {
            codec?.signalEndOfInputStream()
            // Drain encoder briefly
            val info = MediaCodec.BufferInfo()
            var drained = 0
            while (drained < 20) {
                val outIdx = codec?.dequeueOutputBuffer(info, 10000) ?: break
                if (outIdx >= 0) codec?.releaseOutputBuffer(outIdx, false)
                drained++
            }
        } catch (_: Throwable) {}
        try { codec?.stop() } catch (_: Throwable) {}
        try { codec?.release() } catch (_: Throwable) {}
        try { muxer?.stop() } catch (_: Throwable) {}
        try { muxer?.release() } catch (_: Throwable) {}
        try { ns?.release() } catch (_: Throwable) {}
        try { agc?.release() } catch (_: Throwable) {}
        try { aec?.release() } catch (_: Throwable) {}
        try { audioRecord?.release() } catch (_: Throwable) {}
        codec = null; muxer = null; audioRecord = null; ns = null; agc = null; aec = null

        recordThread?.join(3000)
        recordThread = null

        return outputFile.takeIf { it.exists() && it.length() > 0 }
    }
}
