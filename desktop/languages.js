// Shared Region & Language registry for AI Recorder Companion (Desktop)
const LANGUAGES = [
  { code: 'ml', name: 'Malayalam', region: 'India', nativeName: 'മലയാളം', locale: 'ml-IN', itc: 'ml-t-i0-und', kbLabel: 'Manglish', speaker: 'വ്യക്തി', scriptRule: 'Use proper Malayalam Unicode chillus (ൻ, ർ, ൽ, ൾ, ൺ) and standard punctuation.' },
  { code: 'en', name: 'English', region: 'Global', nativeName: 'English', locale: 'en-US', itc: null, kbLabel: null, speaker: 'Speaker', scriptRule: 'Use clear, natural English spelling and punctuation.' },
  { code: 'hi', name: 'Hindi', region: 'India', nativeName: 'हिन्दी', locale: 'hi-IN', itc: 'hi-t-i0-und', kbLabel: 'Hinglish', speaker: 'वक्ता', scriptRule: 'Use proper Devanagari script and punctuation.' },
  { code: 'ta', name: 'Tamil', region: 'India', nativeName: 'தமிழ்', locale: 'ta-IN', itc: 'ta-t-i0-und', kbLabel: 'Tanglish', speaker: 'நபர்', scriptRule: 'Use standard Tamil Unicode orthography and punctuation.' },
  { code: 'kn', name: 'Kannada', region: 'India', nativeName: 'ಕನ್ನಡ', locale: 'kn-IN', itc: 'kn-t-i0-und', kbLabel: 'Kanglish', speaker: 'ವ್ಯಕ್ತಿ', scriptRule: 'Use standard Kannada Unicode orthography and punctuation.' },
  { code: 'te', name: 'Telugu', region: 'India', nativeName: 'తెలుగు', locale: 'te-IN', itc: 'te-t-i0-und', kbLabel: 'Tenglish', speaker: 'వ్యక్తి', scriptRule: 'Use standard Telugu Unicode orthography and punctuation.' },
  { code: 'bn', name: 'Bengali', region: 'India', nativeName: 'বাংলা', locale: 'bn-IN', itc: 'bn-t-i0-und', kbLabel: 'Banglish', speaker: 'বক্তা', scriptRule: 'Use standard Bengali Unicode script and punctuation.' },
  { code: 'mr', name: 'Marathi', region: 'India', nativeName: 'मराठी', locale: 'mr-IN', itc: 'mr-t-i0-und', kbLabel: 'Marathi-En', speaker: 'वक्ता', scriptRule: 'Use standard Devanagari Marathi orthography and punctuation.' },
  { code: 'gu', name: 'Gujarati', region: 'India', nativeName: 'ગુજરાતી', locale: 'gu-IN', itc: 'gu-t-i0-und', kbLabel: 'Gujlish', speaker: 'વક્તા', scriptRule: 'Use standard Gujarati Unicode script and punctuation.' },
  { code: 'pa', name: 'Punjabi', region: 'India', nativeName: 'ਪੰਜਾਬੀ', locale: 'pa-IN', itc: 'pa-t-i0-und', kbLabel: 'Punjabi-En', speaker: 'ਬੁਲਾਰਾ', scriptRule: 'Use standard Gurmukhi Unicode script and punctuation.' },
  { code: 'zh', name: 'Chinese (Simplified)', region: 'China', nativeName: '简体中文', locale: 'zh-CN', itc: 'zh-t-i0-pinyin', kbLabel: 'Pinyin', speaker: '说话人', scriptRule: 'Use accurate Simplified Chinese characters and standard Chinese punctuation.' },
  { code: 'ja', name: 'Japanese', region: 'Japan', nativeName: '日本語', locale: 'ja-JP', itc: 'ja-t-i0-und', kbLabel: 'Romaji', speaker: '話者', scriptRule: 'Use natural Japanese kanji/kana and standard punctuation.' },
  { code: 'ko', name: 'Korean', region: 'Korea', nativeName: '한국어', locale: 'ko-KR', itc: null, kbLabel: null, speaker: '화자', scriptRule: 'Use standard Korean Hangul orthography and punctuation.' },
  { code: 'ar', name: 'Arabic', region: 'Middle East', nativeName: 'العربية', locale: 'ar-SA', itc: 'ar-t-i0-und', kbLabel: 'Arabizi', speaker: 'المتحدث', scriptRule: 'Use accurate Arabic script and standard punctuation.' },
  { code: 'fr', name: 'French', region: 'France', nativeName: 'Français', locale: 'fr-FR', itc: null, kbLabel: null, speaker: 'Intervenant', scriptRule: 'Use proper French accents and standard French punctuation.' },
  { code: 'es', name: 'Spanish', region: 'Spain / LatAm', nativeName: 'Español', locale: 'es-ES', itc: null, kbLabel: null, speaker: 'Hablante', scriptRule: 'Use proper Spanish accents and punctuation.' },
  { code: 'de', name: 'German', region: 'Germany', nativeName: 'Deutsch', locale: 'de-DE', itc: null, kbLabel: null, speaker: 'Sprecher', scriptRule: 'Use proper German umlauts, capitalization, and punctuation.' },
  { code: 'pt', name: 'Portuguese', region: 'Brazil / Portugal', nativeName: 'Português', locale: 'pt-BR', itc: null, kbLabel: null, speaker: 'Orador', scriptRule: 'Use proper Portuguese accents and punctuation.' },
  { code: 'it', name: 'Italian', region: 'Italy', nativeName: 'Italiano', locale: 'it-IT', itc: null, kbLabel: null, speaker: 'Oratore', scriptRule: 'Use proper Italian accents and punctuation.' },
  { code: 'ru', name: 'Russian', region: 'Russia', nativeName: 'Русский', locale: 'ru-RU', itc: 'ru-t-i0-und', kbLabel: 'Translit', speaker: 'Спикер', scriptRule: 'Use accurate Cyrillic script and Russian punctuation.' },
];

function getLanguage(code) {
  return LANGUAGES.find(l => l.code === String(code || '').toLowerCase()) || LANGUAGES[0];
}

module.exports = { LANGUAGES, getLanguage };
