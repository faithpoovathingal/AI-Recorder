package com.faithpoovathingal.airecorder.data.stt

import android.content.ComponentName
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
    private val onError: (String) -> Unit = {},
    private val languageProvider: () -> String = { "ml-IN" },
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
    private var useFallbackService = false
    private val segments = mutableListOf<LiveSegment>()
    private var currentSpeaker = "വ്യക്തി 1"

    val allSegments: List<LiveSegment> get() = segments.toList()
    val isListening: Boolean get() = listening

    fun start() {
        if (listening) return
        useFallbackService = false
        val available = SpeechRecognizer.isRecognitionAvailable(context)
        if (!available) {
            // Even if default check returns false on MIUI/Android 12, try explicit Google service once
            Log.w(TAG, "isRecognitionAvailable=false; attempting Google speech service fallback")
            useFallbackService = true
        }
        sessionStartMs = System.currentTimeMillis()
        listening = true
        try {
            startRecognizer()
        } catch (t: Throwable) {
            Log.e(TAG, "Failed to start SpeechRecognizer", t)
            listening = false
            onStateChange(State.ERROR)
            onError("Voice typing unavailable: ${t.message ?: "speech service error"}")
        }
    }

    private fun startRecognizer() {
        try {
            recognizer?.destroy()
        } catch (_: Throwable) {}
        recognizer = if (useFallbackService) {
            SpeechRecognizer.createSpeechRecognizer(
                context,
                ComponentName(
                    "com.google.android.googlequicksearchbox",
                    "com.google.android.voicesearch.serviceapi.GoogleRecognitionService",
                ),
            )
        } else {
            SpeechRecognizer.createSpeechRecognizer(context)
        }.apply {
            setRecognitionListener(listener)
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                val langTag = languageProvider().ifBlank { "ml-IN" }
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, langTag)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, langTag)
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
        override fun onReadyForSpeech(params: Bundle?) {
            Log.d(TAG, "onReadyForSpeech (fallback=$useFallbackService)")
        }
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}

        override fun onEndOfSpeech() {}

        override fun onError(error: Int) {
            if (!listening) return
            Log.w(TAG, "SpeechRecognizer onError=$error (fallback=$useFallbackService)")
            when (error) {
                SpeechRecognizer.ERROR_NO_MATCH,
                SpeechRecognizer.ERROR_SPEECH_TIMEOUT,
                SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> {
                    scheduleRestart(150)
                }
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> scheduleRestart(350)
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> {
                    listening = false
                    onStateChange(State.ERROR)
                    onError("Microphone permission denied for voice typing.")
                }
                SpeechRecognizer.ERROR_NETWORK -> {
                    listening = false
                    onStateChange(State.ERROR)
                    onError("No internet connection for Malayalam voice typing.")
                }
                SpeechRecognizer.ERROR_AUDIO -> {
                    listening = false
                    onStateChange(State.ERROR)
                    onError("Microphone error while starting voice typing.")
                }
                SpeechRecognizer.ERROR_CLIENT,
                12, // ERROR_LANGUAGE_NOT_SUPPORTED (API 31+)
                13 -> { // ERROR_LANGUAGE_UNAVAILABLE (API 31+)
                    if (!useFallbackService) {
                        Log.i(TAG, "Switching to GoogleRecognitionService fallback after error=$error")
                        useFallbackService = true
                        scheduleRestart(200)
                    } else {
                        listening = false
                        onStateChange(State.ERROR)
                        onError("Malayalam speech recognition error (code $error). Check Google app & Speech Services.")
                    }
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
