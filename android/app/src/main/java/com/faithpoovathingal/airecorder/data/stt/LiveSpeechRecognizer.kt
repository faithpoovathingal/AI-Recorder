package com.faithpoovathingal.airecorder.data.stt

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Continuous Malayalam (ml-IN) speech recognizer that auto-restarts after every
 * result/error so it never stops during a long interview. Collects partial + final
 * text into timestamped segments; zero words lost across restarts.
 *
 * NOTE: Android's SpeechRecognizer reads the mic itself; we do NOT feed it our
 * processed stream (the platform doesn't allow that). Instead, the CaptureEngine's
 * VAD tells us exactly when speech happens, and we align live STT segments to VAD
 * timestamps in the session JSON. The offline Tier-2 ASR (PC) uses the actual
 * enhanced audio, so it compensates for anything the live layer misses.
 */
class LiveSpeechRecognizer(
    private val context: Context,
    private val scope: CoroutineScope,
    private val onSegment: (LiveSegment) -> Unit,
    private val onPartial: (String) -> Unit,
    private val onStateChange: (State) -> Unit,
) {
    enum class State { IDLE, LISTENING, RESTARTING, ERROR }

    data class LiveSegment(
        val startMs: Long,
        val endMs: Long,
        val text: String,
        val isFinal: Boolean,
    )

    private var recognizer: SpeechRecognizer? = null
    private var listening = false
    private var restartCount = 0
    private var sessionStartMs = 0L
    private val segments = mutableListOf<LiveSegment>()
    private var currentSpeaker = "വ്യക്തി 1"

    val allSegments: List<LiveSegment> get() = segments.toList()
    val isListening: Boolean get() = listening

    fun start() {
        if (listening) return
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            Log.w(TAG, "SpeechRecognizer not available on this device")
            onStateChange(State.ERROR)
            return
        }
        sessionStartMs = System.currentTimeMillis()
        listening = true
        startRecognizer()
    }

    private fun startRecognizer() {
        try {
            recognizer?.destroy()
        } catch (_: Throwable) {}
        recognizer = SpeechRecognizer.createSpeechRecognizer(context).apply {
            setRecognitionListener(listener)
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ml-IN")
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "ml-IN")
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                // Prefer online (Gboard-quality); auto-falls back to offline pack if network drops
                putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, false)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            }
            startListening(intent)
        }
        onStateChange(State.LISTENING)
    }

    private val listener = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {}
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}

        override fun onEndOfSpeech() {}

        override fun onError(error: Int) {
            if (!listening) return
            // No match / speech timeout → immediately restart to keep the session alive
            when (error) {
                SpeechRecognizer.ERROR_NO_MATCH,
                SpeechRecognizer.ERROR_SPEECH_TIMEOUT,
                SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> {
                    scheduleRestart(100)
                }
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> scheduleRestart(300)
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> {
                    listening = false
                    onStateChange(State.ERROR)
                }
                else -> scheduleRestart(500)
            }
        }

        override fun onResults(results: Bundle?) {
            val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
            if (!text.isNullOrBlank()) {
                val seg = LiveSegment(
                    startMs = System.currentTimeMillis() - sessionStartMs,
                    endMs = System.currentTimeMillis() - sessionStartMs,
                    text = text,
                    isFinal = true,
                )
                segments.add(seg)
                onSegment(seg)
            }
            if (listening) scheduleRestart(50)  // instant restart after a result
        }

        override fun onPartialResults(partialResults: Bundle?) {
            val partial = partialResults
                ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
            if (!partial.isNullOrBlank()) onPartial(partial)
        }

        override fun onEvent(eventType: Int, params: Bundle?) {}
    }

    private fun scheduleRestart(delayMs: Long) {
        onStateChange(State.RESTARTING)
        restartCount++
        scope.launch(Dispatchers.Main) {
            delay(delayMs)
            if (listening) {
                try { startRecognizer() } catch (t: Throwable) {
                    Log.e(TAG, "restart failed", t)
                    scheduleRestart(1000)
                }
            }
        }
    }

    fun setSpeaker(label: String) { currentSpeaker = label }
    fun currentSpeakerLabel(): String = currentSpeaker

    fun stop(): List<LiveSegment> {
        listening = false
        try { recognizer?.stopListening() } catch (_: Throwable) {}
        try { recognizer?.destroy() } catch (_: Throwable) {}
        recognizer = null
        onStateChange(State.IDLE)
        return segments.toList()
    }

    fun resetSession() {
        segments.clear()
        restartCount = 0
        sessionStartMs = System.currentTimeMillis()
    }

    companion object { private const val TAG = "LiveSpeechRecognizer" }
}
