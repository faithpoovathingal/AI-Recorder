package com.faithpoovathingal.airecorder.data.asr

object TinyAsrNative {
    init {
        System.loadLibrary("tinyasr_jni")
    }

    external fun version(): Int

    external fun transcribePcmFile(
        modelPath: String,
        vadPath: String,
        paraPath: String,
        pcmPath: String,
        lang: String,
        contextTitle: String,
        beam: Int,
        threads: Int,
    ): String
}
