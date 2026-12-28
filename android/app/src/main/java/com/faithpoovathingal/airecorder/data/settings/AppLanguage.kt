package com.faithpoovathingal.airecorder.data.settings

/**
 * Global Region & Language registry for AI Recorder.
 * Controls transcription prompts, phonetic keyboard transliteration, voice dictation locale,
 * AI Rewrite output language, and Scan & OCR script rules.
 */
data class AppLanguage(
    val code: String,
    val name: String,
    val region: String,
    val nativeName: String,
    val speechLocale: String,
    val inputToolsCode: String?,
    val keyboardLabel: String?,
    val speakerLabel: String,
    val scriptRule: String,
) {
    val supportsTransliteration: Boolean get() = !inputToolsCode.isNullOrBlank()
    val displayLabel: String get() = "$name — $nativeName ($region)"

    companion object {
        val MALAYALAM = AppLanguage(
            code = "ml", name = "Malayalam", region = "India", nativeName = "മലയാളം",
            speechLocale = "ml-IN", inputToolsCode = "ml-t-i0-und", keyboardLabel = "Manglish",
            speakerLabel = "വ്യക്തി",
            scriptRule = "Use proper Malayalam Unicode chillus (ൻ, ർ, ൽ, ൾ, ൺ) and standard punctuation.",
        )

        val ALL: List<AppLanguage> = listOf(
            MALAYALAM,
            AppLanguage("en", "English", "Global", "English", "en-US", null, null, "Speaker", "Use clear, natural English spelling and punctuation."),
            AppLanguage("hi", "Hindi", "India", "हिन्दी", "hi-IN", "hi-t-i0-und", "Hinglish", "वक्ता", "Use proper Devanagari script and punctuation."),
            AppLanguage("ta", "Tamil", "India", "தமிழ்", "ta-IN", "ta-t-i0-und", "Tanglish", "நபர்", "Use standard Tamil Unicode orthography and punctuation."),
            AppLanguage("kn", "Kannada", "India", "ಕನ್ನಡ", "kn-IN", "kn-t-i0-und", "Kanglish", "ವ್ಯಕ್ತಿ", "Use standard Kannada Unicode orthography and punctuation."),
            AppLanguage("te", "Telugu", "India", "తెలుగు", "te-IN", "te-t-i0-und", "Tenglish", "వ్యక్తి", "Use standard Telugu Unicode orthography and punctuation."),
            AppLanguage("bn", "Bengali", "India", "বাংলা", "bn-IN", "bn-t-i0-und", "Banglish", "বক্তা", "Use standard Bengali Unicode script and punctuation."),
            AppLanguage("mr", "Marathi", "India", "मराठी", "mr-IN", "mr-t-i0-und", "Marathi-En", "वक्ता", "Use standard Devanagari Marathi orthography and punctuation."),
            AppLanguage("gu", "Gujarati", "India", "ગુજરાતી", "gu-IN", "gu-t-i0-und", "Gujlish", "વક્તા", "Use standard Gujarati Unicode script and punctuation."),
            AppLanguage("pa", "Punjabi", "India", "ਪੰਜਾਬੀ", "pa-IN", "pa-t-i0-und", "Punjabi-En", "ਬੁਲਾਰਾ", "Use standard Gurmukhi Unicode script and punctuation."),
            AppLanguage("zh", "Chinese (Simplified)", "China", "简体中文", "zh-CN", "zh-t-i0-pinyin", "Pinyin", "说话人", "Use accurate Simplified Chinese characters and standard Chinese punctuation."),
            AppLanguage("ja", "Japanese", "Japan", "日本語", "ja-JP", "ja-t-i0-und", "Romaji", "話者", "Use natural Japanese kanji/kana and standard punctuation."),
            AppLanguage("ko", "Korean", "Korea", "한국어", "ko-KR", null, null, "화자", "Use standard Korean Hangul orthography and punctuation."),
            AppLanguage("ar", "Arabic", "Middle East", "العربية", "ar-SA", "ar-t-i0-und", "Arabizi", "المتحدث", "Use accurate Arabic script and standard punctuation."),
            AppLanguage("fr", "French", "France", "Français", "fr-FR", null, null, "Intervenant", "Use proper French accents and standard French punctuation."),
            AppLanguage("es", "Spanish", "Spain / LatAm", "Español", "es-ES", null, null, "Hablante", "Use proper Spanish accents and punctuation."),
            AppLanguage("de", "German", "Germany", "Deutsch", "de-DE", null, null, "Sprecher", "Use proper German umlauts, capitalization, and punctuation."),
            AppLanguage("pt", "Portuguese", "Brazil / Portugal", "Português", "pt-BR", null, null, "Orador", "Use proper Portuguese accents and punctuation."),
            AppLanguage("it", "Italian", "Italy", "Italiano", "it-IT", null, null, "Oratore", "Use proper Italian accents and punctuation."),
            AppLanguage("ru", "Russian", "Russia", "Русский", "ru-RU", "ru-t-i0-und", "Translit", "Спикер", "Use accurate Cyrillic script and Russian punctuation."),
        )

        fun fromCode(code: String?): AppLanguage =
            ALL.firstOrNull { it.code.equals(code?.trim(), ignoreCase = true) } ?: MALAYALAM
    }
}
