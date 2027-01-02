/* AI Recorder Companion — Web Edition (Unified M3 Expressive UI, zero hardcoded secrets) */
(function () {
  const APP_VERSION = '1.2.0';
  const LS = {
    theme: 'theme',
    accent: 'accentColor',
    settings: 'air-web-settings',
    docs: 'air-web-docs',
    recAliases: 'air-web-rec-aliases',
    fontSize: 'air-web-font-size',
  };

  const GEMINI_MODELS = [
    'gemini-3.6-flash',
    'gemini-3.8-flash',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
  ];

  const AUDIO_KINDS = new Set(['mp3', 'm4a', 'wav', 'ogg', 'aac', 'flac', '3gp', 'webm', 'opus']);

  const LANGUAGES = [
    { code: 'ml', name: 'Malayalam', region: 'India', nativeName: 'മലയാളം', locale: 'ml-IN', itc: 'ml-t-i0-und', kbLabel: 'Manglish', speaker: 'വ്യക്തി', scriptRule: 'Use proper Malayalam Unicode chillus (ൻ, ർ, ൽ, ൾ, ൺ) and punctuation.' },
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

  function getLang() {
    const code = state?.settings?.language || 'ml';
    return LANGUAGES.find(l => l.code === code) || LANGUAGES[0];
  }

  const ACCENT_PALETTES = {
    purple:  { label: 'Purple',  dark: ['#B69DFF', '#9A7EF7', '#4B3A78', 'rgba(182, 157, 255, 0.13)'], light: ['#6D3FD1', '#5B32B8', '#EBDDFF', 'rgba(109, 63, 209, 0.10)'] },
    blue:    { label: 'Blue',    dark: ['#60A5FA', '#3B82F6', '#1E3A5F', 'rgba(96, 165, 250, 0.14)'],  light: ['#2563EB', '#1D4ED8', '#DBEAFE', 'rgba(37, 99, 235, 0.10)'] },
    teal:    { label: 'Teal',    dark: ['#2DD4BF', '#14B8A6', '#134E4A', 'rgba(45, 212, 191, 0.14)'],  light: ['#0D9488', '#0F766E', '#CCFBF1', 'rgba(13, 148, 136, 0.10)'] },
    emerald: { label: 'Emerald', dark: ['#34D399', '#10B981', '#14532D', 'rgba(52, 211, 153, 0.14)'],  light: ['#059669', '#047857', '#D1FAE5', 'rgba(5, 150, 105, 0.10)'] },
    amber:   { label: 'Amber',   dark: ['#FBBF24', '#F59E0B', '#583B0B', 'rgba(251, 191, 36, 0.14)'],  light: ['#D97706', '#B45309', '#FEF3C7', 'rgba(217, 119, 6, 0.10)'] },
    rose:    { label: 'Rose',    dark: ['#FB7185', '#F43F5E', '#5C1B29', 'rgba(251, 113, 133, 0.14)'], light: ['#E11D48', '#BE123C', '#FFE4E6', 'rgba(225, 29, 72, 0.10)'] },
  };

  const ICON = {
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11"/></svg>',
    rotateCcw: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5 5l1.6 1.6M17.4 17.4L19 19M19 5l-1.6 1.6M6.6 17.4L5 19"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/></svg>',
  };

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }
  function esc(str) {
    return String(str || '').replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[m]));
  }
  function cleanTitle(str) {
    return String(str || '').replace(/\u200B/g, '').replace(/[\\/:*?"<>|]/g, '_').trim().slice(0, 120) || 'Untitled';
  }
  function fmtSize(bytes) {
    if (!bytes) return '0 KB';
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  function fmtDate(ms) {
    if (!ms) return '';
    return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }
  function toast(text, color = 'accent') {
    const stack = document.getElementById('toast-stack');
    const el = document.createElement('div');
    el.className = `toast ${color}`;
    el.textContent = text;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }

  const state = {
    settings: loadJson(LS.settings, { geminiKeys: [], syncUrl: '', syncKey: '', language: 'ml' }),
    docs: loadJson(LS.docs, {}), // lowerTitle -> { title, content, size, updatedAt, synced, cloudId, loaded }
    remoteAudio: [], // [{ id, title, kind, size, updated_at }]
    view: 'transcripts', // 'recordings' | 'transcripts'
    search: '',
    activeType: null, // 'transcript' | 'recording'
    activeKey: null,
    segmentsMode: false,
    bookView: false,
    bookPage: 0,
    bookPages: [],
    bookTurnDir: '',
    bookFontSize: parseInt(localStorage.getItem('air-web-book-font') || '16', 10) || 16,
    manglishOn: true,
    manglishWord: '',
    manglishRange: null,
    manglishSuggestions: [],
    manglishCache: new Map(),
    findOpen: false,
    moreOpen: false,
    undoText: null,
    micListening: false,
    voiceRec: null,
    fontSize: parseInt(localStorage.getItem(LS.fontSize) || '17', 10) || 17,
    audioUrl: null,
    saveTimer: null,
    segments: [],
  };

  // Build exact Desktop Companion shell
  const root = document.getElementById('root');
  root.innerHTML = `
    <div class="topbar">
      <button class="btn small mobile-menu-btn" id="btn-menu" aria-label="Toggle library">${ICON.menu}</button>
      <a href="../" class="logo" title="AI Recorder Homepage">
        <svg class="app-logo-mark" width="28" height="28" viewBox="0 0 256 256" aria-hidden="true">
          <defs>
            <linearGradient id="air-bar-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" class="logo-stop-top"/>
              <stop offset="100%" class="logo-stop-bot"/>
            </linearGradient>
          </defs>
          <rect class="logo-bg" x="4" y="4" width="248" height="248" rx="58"/>
          <rect x="44"  y="90" width="24" height="76"  rx="12" fill="url(#air-bar-grad)"/>
          <rect x="80"  y="62" width="24" height="132" rx="12" fill="url(#air-bar-grad)"/>
          <rect x="116" y="40" width="24" height="176" rx="12" fill="url(#air-bar-grad)"/>
          <rect x="152" y="70" width="24" height="116" rx="12" fill="url(#air-bar-grad)"/>
          <rect x="188" y="98" width="24" height="60"  rx="12" fill="url(#air-bar-grad)"/>
        </svg>
        <span><b>AI</b> Recorder Companion</span>
        <span class="ver-pill" title="Web App version">v${APP_VERSION}</span>
      </a>
      <div class="cloud-badge" id="cloud-badge">not connected</div>
      <button class="lang-badge" id="lang-badge" title="Change Region &amp; Language"></button>
      <button class="btn small" id="btn-sync" aria-label="Sync">${ICON.refresh}<span class="btn-lbl"> Sync</span></button>
      <button class="btn small" id="btn-settings" title="Settings" aria-label="Settings">${ICON.settings}<span class="btn-lbl"> Settings</span></button>
      <div class="topbar-spacer"></div>
      <button class="theme-toggle" id="theme-toggle" title="Toggle light / dark mode" aria-label="Toggle theme"></button>
    </div>
    <div class="body-row">
      <div class="sidebar-backdrop" id="sidebar-backdrop" hidden></div>
      <div class="library" id="library">
        <div class="lib-head-mobile">
          <span>Library</span>
          <button type="button" class="lib-close-btn" id="btn-lib-close" aria-label="Close library">&times;</button>
        </div>
        <div class="lib-tabs">
          <button class="tab" data-view="recordings">Recordings</button>
          <button class="tab active" data-view="transcripts">Transcripts</button>
        </div>
        <div class="lib-search">
          <input type="text" id="lib-search" placeholder="Search files…">
        </div>
        <div class="lib-actions">
          <button class="btn small primary" id="btn-record-new" title="Record audio directly from your mic">${ICON.mic} Record</button>
          <button class="btn small" id="btn-import" style="flex:1;justify-content:center;" title="Import audio, PDF, TXT, or book photo(s) with OCR">${ICON.doc} Import</button>
          <button class="btn small" id="btn-merge" title="Combine multiple transcripts into one chapter">Merge</button>
        </div>
        <div class="file-list" id="file-list"></div>
      </div>
      <div class="editor" id="editor-pane"></div>
    </div>
  `;

  const fileListEl = document.getElementById('file-list');
  const editorPane = document.getElementById('editor-pane');
  const cloudBadge = document.getElementById('cloud-badge');
  const langBadge = document.getElementById('lang-badge');
  const modalLayer = document.getElementById('modal-layer');

  function updateLangBadge() {
    if (!langBadge) return;
    const lang = getLang();
    const shortName = lang.name.replace(/\s*\(.*?\)\s*/g, '').trim();
    langBadge.innerHTML = `${ICON.globe}<span>${esc(shortName)}</span><span class="lang-region">· ${esc(lang.region)}</span>`;
    langBadge.title = `Region & Language: ${lang.name} (${lang.region}${lang.kbLabel ? ' · ' + lang.kbLabel : ''}) — click to change`;
    const btnImport = document.getElementById('btn-import');
    if (btnImport) btnImport.title = `Import audio, PDF, TXT, or book photo(s) with ${lang.name} OCR`;
  }
  if (langBadge) langBadge.addEventListener('click', openSettings);
  updateLangBadge();

  // Theme & Accent (identical to Desktop Companion)
  function applyAccent(key) {
    const k = ACCENT_PALETTES[key] ? key : 'purple';
    const mode = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    const [accent, deep, container, soft] = ACCENT_PALETTES[k][mode];
    const st = document.documentElement.style;
    st.setProperty('--accent', accent);
    st.setProperty('--accent-deep', deep);
    st.setProperty('--accent-container', container);
    st.setProperty('--accent-soft', soft);
    try { localStorage.setItem(LS.accent, k); } catch {}
  }
  function applyTheme(mode) {
    const next = mode === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    document.getElementById('theme-toggle').innerHTML = next === 'dark' ? ICON.sun : ICON.moon;
    const tc = document.getElementById('theme-color-meta');
    if (tc) tc.setAttribute('content', next === 'dark' ? '#131218' : '#FDF8FD');
    applyAccent(localStorage.getItem(LS.accent) || 'purple');
    try { localStorage.setItem(LS.theme, next); } catch {}
  }
  applyTheme(localStorage.getItem(LS.theme) || 'dark');

  document.getElementById('theme-toggle').addEventListener('click', () => {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });
  const libEl = document.getElementById('library');
  const libBackdrop = document.getElementById('sidebar-backdrop');
  const syncDrawerBackdrop = () => {
    if (!libBackdrop) return;
    if (libEl.classList.contains('open')) libBackdrop.removeAttribute('hidden');
    else libBackdrop.setAttribute('hidden', '');
  };
  document.getElementById('btn-menu').addEventListener('click', () => {
    libEl.classList.toggle('open');
    syncDrawerBackdrop();
  });
  if (libBackdrop) libBackdrop.addEventListener('click', () => {
    libEl.classList.remove('open');
    syncDrawerBackdrop();
  });
  document.getElementById('btn-lib-close')?.addEventListener('click', () => {
    libEl.classList.remove('open');
    syncDrawerBackdrop();
  });
  // Keep backdrop synced if any item click removes 'open'
  if (window.MutationObserver) {
    new MutationObserver(syncDrawerBackdrop).observe(libEl, { attributes: true, attributeFilter: ['class'] });
  }

  // Cloud Sync
  function hasSync() {
    return Boolean((state.settings.syncUrl || '').trim() && (state.settings.syncKey || '').trim());
  }
  function syncBase() {
    return String(state.settings.syncUrl || '').trim().replace(/\/+$/, '');
  }
  function setCloudBadge(text, cls = '') {
    cloudBadge.textContent = text;
    cloudBadge.className = `cloud-badge ${cls}`;
  }

  async function syncNow(silent = false) {
    if (!hasSync()) {
      setCloudBadge('not connected', '');
      if (!silent) openSettings();
      return;
    }
    setCloudBadge('syncing…', '');
    try {
      const resp = await fetch(`${syncBase()}/list?since=0`, {
        headers: { 'X-API-Key': state.settings.syncKey },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const files = Array.isArray(data.files) ? data.files : [];
      const recAliases = loadJson(LS.recAliases, {});
      state.remoteAudio = files
        .filter(f => AUDIO_KINDS.has(String(f.kind || '').toLowerCase()))
        .map(f => ({ ...f, title: recAliases[String(f.id)] || f.title }));
      const remoteTxt = files.filter(f => String(f.kind || '').toLowerCase() === 'txt');

      for (const rf of remoteTxt) {
        const title = cleanTitle(rf.title);
        const key = title.toLowerCase();
        const serverMs = rf.updated_at > 1e12 ? rf.updated_at : rf.updated_at * 1000;
        const local = state.docs[key];
        if (!local || serverMs > (local.updatedAt || 0) + 3000) {
          state.docs[key] = {
            ...(local || {}),
            title,
            cloudId: rf.id,
            size: rf.size,
            updatedAt: serverMs,
            synced: true,
            loaded: Boolean(local?.loaded && local?.updatedAt >= serverMs),
            content: local?.content || '',
          };
        } else if (!local.cloudId) {
          local.cloudId = rf.id;
        }
      }
      saveJson(LS.docs, state.docs);
      const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setCloudBadge(`synced ${t}`, 'ok');
      renderLibrary();
      if (!silent) toast(`Synced ${remoteTxt.length} transcripts & ${state.remoteAudio.length} recordings`, 'green');
    } catch (err) {
      setCloudBadge('sync error', 'err');
      if (!silent) toast(`Sync failed: ${err.message}`, 'red');
    }
  }

  async function pushDoc(doc) {
    if (!hasSync()) return false;
    try {
      const resp = await fetch(`${syncBase()}/upload?title=${encodeURIComponent(doc.title)}&kind=txt&origin=web`, {
        method: 'POST',
        headers: { 'X-API-Key': state.settings.syncKey, 'Content-Type': 'text/plain; charset=utf-8' },
        body: new Blob([doc.content || ''], { type: 'text/plain;charset=utf-8' }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const out = await resp.json();
      doc.cloudId = out.id || doc.cloudId;
      doc.updatedAt = out.updated_at || Date.now();
      doc.size = out.size || (doc.content || '').length;
      doc.synced = true;
      saveJson(LS.docs, state.docs);
      renderLibrary();
      return true;
    } catch (err) {
      toast(`Upload failed: ${err.message}`, 'red');
      return false;
    }
  }

  // Unified Rename & Delete helpers (work from listing rows AND open view)
  function renameTranscriptByKey(key) {
    const doc = state.docs[key];
    if (!doc) return;
    const next = prompt('Rename transcript to:', doc.title);
    if (!next || !next.trim() || next.trim() === doc.title) return;
    const clean = cleanTitle(next.trim());
    const newKey = clean.toLowerCase();
    if (newKey !== key && state.docs[newKey]) {
      return toast('A transcript with that name already exists.', 'red');
    }
    doc.title = clean;
    doc.updatedAt = Date.now();
    doc.synced = false;
    if (newKey !== key) {
      state.docs[newKey] = doc;
      delete state.docs[key];
      if (state.activeType === 'transcript' && state.activeKey === key) {
        state.activeKey = newKey;
      }
    }
    saveJson(LS.docs, state.docs);
    renderLibrary();
    if (state.activeType === 'transcript' && state.activeKey === newKey) renderTranscriptPane();
    if (hasSync()) pushDoc(doc);
    toast('Renamed transcript ✓', 'green');
  }

  async function deleteTranscriptByKey(key) {
    const doc = state.docs[key];
    if (!doc) return;
    if (!confirm(`Delete "${doc.title}"?`)) return;
    if (doc.cloudId && hasSync()) {
      try {
        await fetch(`${syncBase()}/file?id=${encodeURIComponent(doc.cloudId)}`, {
          method: 'DELETE',
          headers: { 'X-API-Key': state.settings.syncKey },
        });
      } catch {}
    }
    delete state.docs[key];
    saveJson(LS.docs, state.docs);
    if (state.activeType === 'transcript' && state.activeKey === key) {
      state.activeKey = null;
      state.activeType = null;
      renderEmpty();
    }
    renderLibrary();
    toast('Deleted transcript', 'green');
  }

  function renameRecordingById(id) {
    const rec = state.remoteAudio.find(a => String(a.id) === String(id));
    if (!rec) return;
    const next = prompt('Rename recording to:', rec.title);
    if (!next || !next.trim() || next.trim() === rec.title) return;
    const clean = cleanTitle(next.trim());
    rec.title = clean;
    const aliases = loadJson(LS.recAliases, {});
    aliases[String(rec.id)] = clean;
    saveJson(LS.recAliases, aliases);
    renderLibrary();
    if (state.activeType === 'recording' && String(state.activeKey) === String(rec.id)) openRecording(rec.id);
    toast('Renamed recording ✓', 'green');
  }

  async function deleteRecordingById(id) {
    const rec = state.remoteAudio.find(a => String(a.id) === String(id));
    if (!rec) return;
    if (!confirm(`Delete recording "${rec.title}" from server?`)) return;
    try {
      if (hasSync()) {
        await fetch(`${syncBase()}/file?id=${encodeURIComponent(rec.id)}`, {
          method: 'DELETE',
          headers: { 'X-API-Key': state.settings.syncKey },
        });
      }
      state.remoteAudio = state.remoteAudio.filter(a => String(a.id) !== String(rec.id));
      if (state.activeType === 'recording' && String(state.activeKey) === String(rec.id)) {
        state.activeKey = null;
        state.activeType = null;
        renderEmpty();
      }
      renderLibrary();
      toast('Deleted recording', 'green');
    } catch (e) { toast(e.message, 'red'); }
  }

  // Library Rendering
  function renderLibrary() {
    const recCount = state.remoteAudio.length;
    const txtCount = Object.keys(state.docs).length;
    document.querySelectorAll('.lib-tabs .tab').forEach(t => {
      t.classList.toggle('active', t.dataset.view === state.view);
      if (t.dataset.view === 'recordings') t.textContent = recCount ? `Recordings (${recCount})` : 'Recordings';
      if (t.dataset.view === 'transcripts') t.textContent = txtCount ? `Transcripts (${txtCount})` : 'Transcripts';
    });
    const q = state.search.trim().toLowerCase();
    if (state.view === 'transcripts') {
      const items = Object.entries(state.docs)
        .filter(([, d]) => !q || d.title.toLowerCase().includes(q))
        .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
      if (!items.length) {
        fileListEl.innerHTML = `<div class="lib-empty">${q ? 'No matching transcripts.' : 'No transcripts yet. Click Sync or Import / Scan.'}</div>`;
        return;
      }
      fileListEl.innerHTML = items.map(([k, d]) => {
        const active = state.activeType === 'transcript' && state.activeKey === k;
        return `<div class="file-item ${active ? 'active' : ''}" role="button" tabindex="0" data-kind="transcript" data-key="${esc(k)}">
          <div class="file-item-main">
            <div class="file-item-title">${esc(d.title)}</div>
            <div class="file-item-meta">
              <span class="${d.synced ? 'meta-tag' : 'meta-local'}">${d.synced ? 'editable' : 'local'}</span>
              <span>${fmtSize(d.size || (d.content || '').length)}</span>
              <span>${esc(fmtDate(d.updatedAt))}</span>
            </div>
          </div>
          <div class="file-item-actions">
            <button type="button" class="row-act-btn row-rename" data-kind="transcript" data-key="${esc(k)}" title="Rename" aria-label="Rename ${esc(d.title)}">${ICON.pen}</button>
            <button type="button" class="row-act-btn danger row-delete" data-kind="transcript" data-key="${esc(k)}" title="Delete" aria-label="Delete ${esc(d.title)}">${ICON.trash}</button>
          </div>
        </div>`;
      }).join('');
    } else {
      const items = state.remoteAudio
        .filter(a => !q || String(a.title || '').toLowerCase().includes(q))
        .sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
      if (!items.length) {
        fileListEl.innerHTML = `<div class="lib-empty">${q ? 'No matching recordings.' : 'No synced recordings yet. Tap Record to start.'}</div>`;
        return;
      }
      fileListEl.innerHTML = items.map(a => {
        const active = state.activeType === 'recording' && String(state.activeKey) === String(a.id);
        return `<div class="file-item ${active ? 'active' : ''}" role="button" tabindex="0" data-kind="recording" data-key="${esc(a.id)}">
          <div class="file-item-main">
            <div class="file-item-title">${esc(a.title)}</div>
            <div class="file-item-meta">
              <span>${esc(String(a.kind || '').toUpperCase())}</span>
              <span>${fmtSize(a.size)}</span>
              <span>${esc(fmtDate(a.updated_at))}</span>
            </div>
          </div>
          <div class="file-item-actions">
            <button type="button" class="row-act-btn row-rename" data-kind="recording" data-key="${esc(a.id)}" title="Rename" aria-label="Rename ${esc(a.title)}">${ICON.pen}</button>
            <button type="button" class="row-act-btn danger row-delete" data-kind="recording" data-key="${esc(a.id)}" title="Delete" aria-label="Delete ${esc(a.title)}">${ICON.trash}</button>
          </div>
        </div>`;
      }).join('');
    }
    fileListEl.querySelectorAll('.file-item').forEach(row => {
      row.addEventListener('click', () => {
        if (row.dataset.kind === 'transcript') openTranscript(row.dataset.key);
        else openRecording(row.dataset.key);
        document.getElementById('library').classList.remove('open');
      });
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.click(); }
      });
    });
    fileListEl.querySelectorAll('.row-rename').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (btn.dataset.kind === 'transcript') renameTranscriptByKey(btn.dataset.key);
        else renameRecordingById(btn.dataset.key);
      });
    });
    fileListEl.querySelectorAll('.row-delete').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (btn.dataset.kind === 'transcript') deleteTranscriptByKey(btn.dataset.key);
        else deleteRecordingById(btn.dataset.key);
      });
    });
  }

  document.querySelectorAll('.lib-tabs .tab').forEach(t => {
    t.addEventListener('click', () => { state.view = t.dataset.view; renderLibrary(); });
  });
  document.getElementById('lib-search').addEventListener('input', (e) => {
    state.search = e.target.value;
    renderLibrary();
  });
  document.getElementById('btn-sync').addEventListener('click', () => syncNow(false));
  document.getElementById('btn-settings').addEventListener('click', openSettings);
  document.getElementById('btn-record-new')?.addEventListener('click', () => { closeDrawer(); openRecorder(); });
  document.getElementById('btn-import').addEventListener('click', () => { closeDrawer(); document.getElementById('import-input').click(); });
  document.getElementById('btn-merge').addEventListener('click', openMergeModal);

  // Empty State
  function closeDrawer() {
    libEl.classList.remove('open');
    syncDrawerBackdrop();
  }

  function formatInlineSafe(raw) {
    return esc(String(raw || ''))
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/&lt;u&gt;([\s\S]*?)&lt;\/u&gt;/g, '<u>$1</u>')
      .replace(/\*\*/g, '');
  }

  function formatBookHtml(raw) {
    const blocks = String(raw || '').split(/\n{2,}/);
    return blocks.map((b) => {
      const trimmed = b.trim();
      if (!trimmed) return '';
      if (/^#{1,2}\s+/.test(trimmed)) {
        return `<h2 class="book-h2">${formatInlineSafe(trimmed.replace(/^#{1,2}\s+/, ''))}</h2>`;
      }
      if (/^###\s+/.test(trimmed)) {
        return `<h3 class="book-h3">${formatInlineSafe(trimmed.replace(/^###\s+/, ''))}</h3>`;
      }
      const formatted = formatInlineSafe(trimmed).replace(/\n/g, '<br/>');
      return `<p>${formatted}</p>`;
    }).filter(Boolean).join('');
  }

  function paginateBookBlocks(raw, isMobile) {
    const fontScale = (state.bookFontSize || 16) / 16;
    const maxChars = Math.max(320, Math.round((isMobile ? 600 : 1050) / (fontScale * fontScale)));
    const source = String(raw || '').trim();
    if (!source) return [''];
    const rawBlocks = source
      .split(/\n{2,}/)
      .flatMap((b) => {
        const t = b.trim();
        if (!t) return [];
        if (t.length <= maxChars) return [t];
        // Split very long block by line or sentence boundary so pages always feel balanced
        const lines = t.split('\n').map(x => x.trim()).filter(Boolean);
        if (lines.length > 1) return lines;
        const out = [];
        let rem = t;
        while (rem.length > maxChars) {
          let cut = rem.lastIndexOf('. ', maxChars);
          if (cut < maxChars * 0.45) cut = rem.lastIndexOf(' ', maxChars);
          if (cut < 1) cut = maxChars;
          out.push(rem.slice(0, cut + 1).trim());
          rem = rem.slice(cut + 1).trim();
        }
        if (rem) out.push(rem);
        return out;
      });
    const pages = [];
    let cur = [];
    let curLen = 0;
    for (const blk of rawBlocks) {
      const len = blk.length + 20;
      const isHeading = /^#{1,3}\s+/.test(blk);
      if (cur.length && (curLen + len > maxChars || (isHeading && curLen > maxChars * 0.65))) {
        pages.push(cur.join('\n\n'));
        cur = [];
        curLen = 0;
      }
      cur.push(blk);
      curLen += len;
    }
    if (cur.length) pages.push(cur.join('\n\n'));
    return pages.length ? pages : [''];
  }

  function renderEmpty() {
    editorPane.innerHTML = `
      <div class="empty-state">
        <div class="empty-tile">${ICON.mic}</div>
        <h2 class="empty-title">AI Recorder Web</h2>
        <p>Record directly from your mic, import audio or PDFs, or connect your Sync server in Settings. All keys stay inside this browser.</p>
        <div class="empty-actions">
          <button class="btn primary" id="empty-record">${ICON.mic} Record Audio</button>
          <button class="btn" id="empty-import">${ICON.doc} Import / Scan Audio or TXT</button>
          <button class="btn" id="empty-new">${ICON.plus} New Blank Transcript</button>
          <button class="btn" id="empty-lib">${ICON.menu} Open Library</button>
          <button class="btn" id="empty-settings">${ICON.settings} Settings &amp; Keys</button>
        </div>
      </div>
    `;
    document.getElementById('empty-record')?.addEventListener('click', openRecorder);
    document.getElementById('empty-import')?.addEventListener('click', () => document.getElementById('import-input')?.click());
    document.getElementById('empty-new')?.addEventListener('click', () => {
      const t = prompt('New transcript title:', `Note_${new Date().toISOString().slice(0, 10)}`);
      if (t && t.trim()) createLocalDoc(t.trim(), '');
    });
    document.getElementById('empty-lib')?.addEventListener('click', () => {
      libEl.classList.add('open');
      syncDrawerBackdrop();
    });
    document.getElementById('empty-settings')?.addEventListener('click', openSettings);
  }

  // ---------- Live Audio Recorder (Works on iPhone Safari / PWA & Desktop) ----------
  const recState = {
    mediaRecorder: null,
    stream: null,
    audioCtx: null,
    analyser: null,
    chunks: [],
    mimeType: '',
    ext: 'webm',
    timerId: null,
    rafId: null,
    elapsedSec: 0,
    isRecording: false,
    isPaused: false,
    blob: null,
    blobUrl: null,
    title: '',
    bars: new Array(44).fill(0.08),
    lastSampleMs: 0,
    silentSinceMs: 0,
    micSilent: false,
  };

  function pickRecorderMime() {
    if (typeof MediaRecorder === 'undefined') return { mimeType: '', ext: 'webm' };
    const candidates = [
      { mimeType: 'audio/mp4', ext: 'm4a' },
      { mimeType: 'audio/webm;codecs=opus', ext: 'webm' },
      { mimeType: 'audio/webm', ext: 'webm' },
      { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg' },
    ];
    for (const c of candidates) {
      try {
        if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c.mimeType)) return c;
      } catch {}
    }
    return { mimeType: '', ext: 'webm' };
  }

  function fmtClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return h > 0
      ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function cleanupRecorderStream() {
    if (recState.timerId) { clearInterval(recState.timerId); recState.timerId = null; }
    if (recState.rafId) { cancelAnimationFrame(recState.rafId); recState.rafId = null; }
    try { recState.stream?.getTracks().forEach(t => t.stop()); } catch {}
    try { recState.audioCtx?.close(); } catch {}
    recState.stream = null;
    recState.audioCtx = null;
    recState.analyser = null;
    recState.mediaRecorder = null;
  }

  function drawRecWaveform() {
    const canvas = document.getElementById('rec-wave-canvas');
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width));
    const h = Math.max(56, Math.round(rect.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const now = performance.now();
    if (recState.isRecording && !recState.isPaused && recState.analyser && now - recState.lastSampleMs > 55) {
      recState.lastSampleMs = now;
      const data = new Uint8Array(recState.analyser.fftSize);
      recState.analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);
      const amp = Math.min(1, Math.max(0.06, rms * 4.5));
      recState.bars.push(amp);
      if (recState.bars.length > 44) recState.bars.shift();
      if (rms < 0.008) {
        if (!recState.silentSinceMs) recState.silentSinceMs = now;
        recState.micSilent = now - recState.silentSinceMs > 3000;
      } else {
        recState.silentSinceMs = 0;
        recState.micSilent = false;
      }
    }

    const styles = getComputedStyle(document.documentElement);
    const color = recState.micSilent
      ? (styles.getPropertyValue('--amber').trim() || '#FFC766')
      : recState.isRecording && !recState.isPaused
        ? (styles.getPropertyValue('--accent').trim() || '#B69DFF')
        : (styles.getPropertyValue('--text-tertiary').trim() || '#84859A');

    const count = 44;
    const gap = 4;
    const barW = Math.max(2, (w - gap * (count - 1)) / count);
    const cy = h / 2;
    const maxH = h * 0.86;
    const t = now * 0.0026;

    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const frac = i / (count - 1);
      const edge = Math.max(0.24, Math.sin(Math.PI * frac));
      const amp = recState.isRecording && !recState.isPaused
        ? (recState.bars[i] || 0.06)
        : recState.isPaused
          ? (recState.bars[i] || 0.06) * 0.65
          : 0.09 + 0.09 * (0.5 + 0.5 * Math.sin(t + i * 0.42));
      const bh = Math.max(5, amp * maxH * edge);
      const x = i * (barW + gap);
      ctx.globalAlpha = (recState.micSilent ? 0.55 : 0.92) * Math.max(0.35, edge);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, cy - bh / 2, barW, bh, barW / 2);
      else ctx.rect(x, cy - bh / 2, barW, bh);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (state.activeType === 'recorder') {
      recState.rafId = requestAnimationFrame(drawRecWaveform);
    }
  }

  function openRecorder() {
    closeDrawer();
    cleanupRecorderStream();
    if (recState.blobUrl) { URL.revokeObjectURL(recState.blobUrl); recState.blobUrl = null; }
    recState.blob = null;
    recState.chunks = [];
    recState.elapsedSec = 0;
    recState.isRecording = false;
    recState.isPaused = false;
    recState.micSilent = false;
    recState.silentSinceMs = 0;
    recState.bars = new Array(44).fill(0.08);
    recState.title = `Recording_${new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '')}`;
    state.activeType = 'recorder';
    state.activeKey = null;
    renderLibrary();
    renderRecorderPane();
  }

  async function startWebRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return toast('Microphone recording requires HTTPS on Safari, Chrome, or Edge.', 'red');
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chosen = pickRecorderMime();
      const mr = chosen.mimeType
        ? new MediaRecorder(stream, { mimeType: chosen.mimeType })
        : new MediaRecorder(stream);
      recState.stream = stream;
      recState.mediaRecorder = mr;
      recState.mimeType = mr.mimeType || chosen.mimeType || 'audio/webm';
      recState.ext = recState.mimeType.includes('mp4') ? 'm4a' : recState.mimeType.includes('ogg') ? 'ogg' : 'webm';
      recState.chunks = [];
      recState.elapsedSec = 0;
      recState.isRecording = true;
      recState.isPaused = false;
      recState.micSilent = false;
      recState.silentSinceMs = 0;
      recState.bars = new Array(44).fill(0.06);
      if (recState.blobUrl) { URL.revokeObjectURL(recState.blobUrl); recState.blobUrl = null; }
      recState.blob = null;

      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          const ac = new AC();
          const src = ac.createMediaStreamSource(stream);
          const analyser = ac.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          recState.audioCtx = ac;
          recState.analyser = analyser;
        }
      } catch {}

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recState.chunks.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(recState.chunks, { type: recState.mimeType });
        recState.blob = blob;
        if (recState.blobUrl) URL.revokeObjectURL(recState.blobUrl);
        recState.blobUrl = URL.createObjectURL(blob);
        recState.isRecording = false;
        recState.isPaused = false;
        cleanupRecorderStream();
        if (state.activeType === 'recorder') renderRecorderPane();
      };
      mr.start(250);
      recState.timerId = setInterval(() => {
        if (!recState.isPaused) {
          recState.elapsedSec += 1;
          const el = document.getElementById('rec-timer');
          if (el) el.textContent = fmtClock(recState.elapsedSec);
        }
      }, 1000);
      renderRecorderPane();
    } catch (err) {
      cleanupRecorderStream();
      toast(`Microphone blocked: ${err.message}`, 'red');
    }
  }

  function renderRecorderPane() {
    const statusText = recState.isPaused
      ? 'Paused'
      : recState.isRecording
        ? (recState.micSilent ? 'No mic input detected' : 'Recording')
        : recState.blob
          ? 'Saved — ready to use'
          : 'Ready';
    const statusCls = recState.isPaused
      ? 'rec-pill paused'
      : recState.isRecording
        ? (recState.micSilent ? 'rec-pill paused' : 'rec-pill live')
        : recState.blob
          ? 'rec-pill saved'
          : 'rec-pill';

    editorPane.innerHTML = `
      <div class="editor-head book-head-bar">
        <button class="btn small" id="rec-back">← Back</button>
        <div class="editor-title" style="text-align:center;">Record Audio</div>
        <div style="width:68px;"></div>
      </div>
      <div class="rec-studio">
        <input type="text" class="rec-title-input" id="rec-title-input" value="${esc(recState.title)}" placeholder="Session title" ${recState.isRecording ? 'disabled' : ''} />
        <div class="rec-wave-card">
          <div class="${statusCls}"><span class="rec-dot"></span>${esc(statusText)}</div>
          <div class="rec-timer" id="rec-timer">${fmtClock(recState.elapsedSec)}</div>
          <canvas id="rec-wave-canvas" class="rec-wave-canvas" aria-label="Live audio waveform"></canvas>
        </div>
        ${recState.blob && !recState.isRecording ? `
          <div class="rec-after-card">
            <audio controls playsinline src="${recState.blobUrl}"></audio>
            <div class="rec-after-actions">
              <button class="btn primary" id="rec-transcribe">${ICON.sparkle} Transcribe</button>
              <button class="btn" id="rec-download">${ICON.download} Download</button>
              ${hasSync() ? `<button class="btn" id="rec-upload">${ICON.refresh} Cloud Sync</button>` : ''}
              <button class="btn danger" id="rec-delete">${ICON.trash} Delete</button>
            </div>
          </div>
        ` : ''}
        <div class="rec-controls">
          ${recState.isRecording ? `
            <button class="rec-ctrl-secondary" id="rec-pause" aria-label="${recState.isPaused ? 'Resume' : 'Pause'}">
              ${recState.isPaused ? '▶' : '❚❚'}
            </button>
            <button class="rec-ctrl-stop" id="rec-stop" aria-label="Stop recording">■</button>
            <div style="width:58px;"></div>
          ` : `
            <button class="btn primary rec-start-btn" id="rec-start">${ICON.mic} ${recState.blob ? 'Record Again' : 'Start Recording'}</button>
          `}
        </div>
      </div>
    `;

    document.getElementById('rec-back')?.addEventListener('click', () => {
      if (recState.isRecording) {
        if (!confirm('Stop and discard current recording?')) return;
        try { recState.mediaRecorder?.stop(); } catch {}
        cleanupRecorderStream();
      }
      state.activeType = null;
      renderEmpty();
    });
    document.getElementById('rec-title-input')?.addEventListener('input', (e) => {
      recState.title = e.target.value;
    });
    document.getElementById('rec-start')?.addEventListener('click', startWebRecording);
    document.getElementById('rec-pause')?.addEventListener('click', () => {
      if (!recState.mediaRecorder) return;
      if (recState.isPaused) {
        try { recState.mediaRecorder.resume(); } catch {}
        recState.isPaused = false;
      } else {
        try { recState.mediaRecorder.pause(); } catch {}
        recState.isPaused = true;
      }
      renderRecorderPane();
    });
    document.getElementById('rec-stop')?.addEventListener('click', () => {
      try { recState.mediaRecorder?.stop(); } catch {}
    });
    document.getElementById('rec-download')?.addEventListener('click', () => {
      if (!recState.blob) return;
      const name = `${cleanTitle(recState.title)}.${recState.ext}`;
      const a = document.createElement('a');
      a.href = recState.blobUrl;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(`Downloaded ${name}`, 'green');
    });
    document.getElementById('rec-upload')?.addEventListener('click', async () => {
      if (!recState.blob || !hasSync()) return;
      showBusy('Uploading recording to Cloud Sync…');
      try {
        const resp = await fetch(`${syncBase()}/upload?title=${encodeURIComponent(cleanTitle(recState.title))}&kind=${encodeURIComponent(recState.ext)}&origin=web`, {
          method: 'POST',
          headers: { 'X-API-Key': state.settings.syncKey, 'Content-Type': recState.mimeType || 'audio/mp4' },
          body: recState.blob,
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        toast('Uploaded to Cloud Sync ✓', 'green');
        syncNow(true);
      } catch (e) { toast(`Upload failed: ${e.message}`, 'red'); }
      finally { hideBusy(); }
    });
    document.getElementById('rec-transcribe')?.addEventListener('click', async () => {
      if (!recState.blob) return;
      if (recState.blob.size > 18 * 1024 * 1024) {
        return toast('Recording exceeds 18 MB browser inline limit — download & transcribe on Desktop/Android.', 'red');
      }
      showBusy('Transcribing recording with Gemini…');
      try {
        const lang = getLang();
        const b64 = await blobToBase64(recState.blob);
        const text = await callGemini([
          { inline_data: { mime_type: recState.mimeType || 'audio/mp4', data: b64 } },
          { text: `Transcribe this audio verbatim into accurate ${lang.name} with [MM:SS] timestamps and speaker turns (**${lang.speaker} 1:**, etc.). ${lang.scriptRule} Output ONLY the transcript.` },
        ], 16384);
        createLocalDoc(recState.title, text);
        toast('Transcription complete ✓', 'green');
      } catch (err) { toast(err.message || 'Transcription failed', 'red'); }
      finally { hideBusy(); }
    });
    document.getElementById('rec-delete')?.addEventListener('click', () => {
      if (!confirm(`Delete "${cleanTitle(recState.title)}"?`)) return;
      if (recState.blobUrl) { URL.revokeObjectURL(recState.blobUrl); recState.blobUrl = null; }
      recState.blob = null;
      recState.chunks = [];
      recState.elapsedSec = 0;
      recState.bars = new Array(44).fill(0.08);
      toast('Recording deleted', 'accent');
      renderRecorderPane();
    });

    if (recState.rafId) cancelAnimationFrame(recState.rafId);
    recState.rafId = requestAnimationFrame(drawRecWaveform);
  }

  // Open Transcript
  async function openTranscript(key) {
    closeDrawer();
    const doc = state.docs[key];
    if (!doc) return;
    if (doc.cloudId && !doc.loaded && hasSync()) {
      showBusy(`Loading "${doc.title}"…`);
      try {
        const resp = await fetch(`${syncBase()}/file?id=${encodeURIComponent(doc.cloudId)}`, {
          headers: { 'X-API-Key': state.settings.syncKey },
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        doc.content = await resp.text();
        doc.loaded = true;
        saveJson(LS.docs, state.docs);
      } catch (err) {
        toast(`Failed to load transcript: ${err.message}`, 'red');
      } finally {
        hideBusy();
      }
    }
    state.activeType = 'transcript';
    state.activeKey = key;
    state.undoText = null;
    state.moreOpen = false;
    state.findOpen = false;
    state.segmentsMode = false;
    state.bookView = false;
    state.bookPage = 0;
    state.bookTurnDir = '';
    if (state.audioUrl) { URL.revokeObjectURL(state.audioUrl); state.audioUrl = null; }
    renderLibrary();
    renderTranscriptPane();
  }

  function extractSpeaker(text) {
    const trimmed = String(text || '').trim();
    const m = trimmed.match(/^(?:\*\*|__)?([^\n:*_]{1,42}?)\s*:\s*(?:\*\*|__)?\s*([\s\S]*)$/);
    if (m) {
      const candidate = m[1].trim();
      const body = m[2].trim();
      if (body && (/\d/.test(candidate) || /^(speaker|interviewer|host|guest|വ്യക്തി|वक्ता|நபர்|ವ್ಯಕ್ತಿ|వ్యక్తి|বক্তা|说话人|話者|화자|المتحدث|intervenant|hablante|sprecher|orador|oratore|спикер)/i.test(candidate) || /^\*\*/.test(trimmed))) {
        const numMatch = candidate.match(/(\d+)/);
        return { speaker: candidate, speakerIdx: numMatch ? parseInt(numMatch[1], 10) : 1, text: body };
      }
    }
    return { speaker: '', speakerIdx: 0, text: trimmed };
  }

  function parseSegments(raw) {
    const text = String(raw || '').trim();
    if (!text) return [];
    const lines = text.split('\n');
    const tsRe = /^[\[\(](\d{1,2}:)?(\d{1,2}):(\d{2})[\]\)]\s*(.*)$/;
    const hasTimestamps = lines.some(l => tsRe.test(l.trim()));

    if (hasTimestamps) {
      const segs = [];
      let cur = null;
      for (const line of lines) {
        const m = line.trim().match(tsRe);
        if (m) {
          if (cur && cur.raw.trim()) segs.push(cur);
          const h = parseInt((m[1] || '').replace(':', '') || '0', 10);
          const min = parseInt(m[2], 10);
          const sec = parseInt(m[3], 10);
          cur = {
            startMs: (h * 3600 + min * 60 + sec) * 1000,
            label: h > 0 ? `${h}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`,
            raw: m[4] || '',
          };
        } else if (cur) {
          cur.raw += (cur.raw ? '\n' : '') + line;
        } else if (line.trim()) {
          cur = { startMs: -1, label: '', raw: line };
        }
      }
      if (cur && cur.raw.trim()) segs.push(cur);
      return segs.map((s) => {
        const sp = extractSpeaker(s.raw);
        return { startMs: s.startMs, label: s.label, speaker: sp.speaker, speakerIdx: sp.speakerIdx, text: sp.text };
      });
    }

    // Fallback 1: Split by speaker turns (**വ്യക്തി 1:**, **Speaker 2:**, etc.)
    const spkLineRe = /^(?:\*\*[^\n*]{1,42}:\*\*|[A-Za-z\u0D00-\u0D7F\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF ]{1,24}\s*\d+\s*:)/;
    const rawParas = text.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
    const hasSpeakers = rawParas.some(p => spkLineRe.test(p)) || lines.some(l => spkLineRe.test(l.trim()));
    if (hasSpeakers) {
      const segs = [];
      let buf = [];
      for (const line of lines) {
        const tr = line.trim();
        if (!tr) { if (buf.length) { segs.push(buf.join('\n')); buf = []; } continue; }
        if (spkLineRe.test(tr) && buf.length) { segs.push(buf.join('\n')); buf = [tr]; }
        else buf.push(tr);
      }
      if (buf.length) segs.push(buf.join('\n'));
      return segs.map((chunk, idx) => {
        const sp = extractSpeaker(chunk);
        return { startMs: -1, label: `#${idx + 1}`, speaker: sp.speaker, speakerIdx: sp.speakerIdx, text: sp.text };
      }).filter(s => s.text);
    }

    // Fallback 2: Split paragraphs, chunking overly long prose blocks for crisp card reading
    const chunks = [];
    for (const para of rawParas) {
      if (para.length <= 340) { chunks.push(para); continue; }
      let rem = para;
      while (rem.length > 340) {
        let cut = rem.lastIndexOf('. ', 340);
        if (cut < 120) cut = rem.lastIndexOf('? ', 340);
        if (cut < 120) cut = rem.lastIndexOf('! ', 340);
        if (cut < 120) cut = rem.lastIndexOf(' ', 340);
        if (cut < 1) cut = 340;
        chunks.push(rem.slice(0, cut + 1).trim());
        rem = rem.slice(cut + 1).trim();
      }
      if (rem) chunks.push(rem);
    }
    return chunks.map((chunk, idx) => ({
      startMs: -1,
      label: `#${idx + 1}`,
      speaker: '',
      speakerIdx: 0,
      text: chunk,
    }));
  }

  function renderTranscriptPane() {
    const doc = state.docs[state.activeKey];
    if (!doc) return renderEmpty();
    const content = doc.content || '';
    const words = content.trim() ? content.trim().split(/\s+/).length : 0;

    if (state.bookView) {
      const isMobile = window.innerWidth <= 720;
      const pages = paginateBookBlocks(content, isMobile);
      state.bookPages = pages;
      if (state.bookPage >= pages.length) state.bookPage = pages.length - 1;
      if (state.bookPage < 0) state.bookPage = 0;
      const curIdx = state.bookPage;
      const total = pages.length;
      const pct = total > 1 ? Math.round(((curIdx + 1) / total) * 100) : 100;
      const turnCls = state.bookTurnDir === 'next' ? 'turn-next' : state.bookTurnDir === 'prev' ? 'turn-prev' : '';
      state.bookTurnDir = '';

      editorPane.innerHTML = `
        <div class="editor-head book-head-bar">
          <button class="btn small" id="btn-close-book">← Editor</button>
          <div class="editor-title" title="${esc(doc.title)}">${esc(doc.title)}</div>
          <div class="font-btns">
            <button id="book-font-dec" aria-label="Decrease book font size">A−</button>
            <button id="book-font-inc" aria-label="Increase book font size">A+</button>
          </div>
          <button class="btn small primary" id="btn-print-book">${ICON.download} <span class="desk-only">Save </span>PDF</button>
        </div>
        <div class="book-reader" id="book-reader">
          <div class="book-stage" id="book-stage">
            <article class="book-page-card ${turnCls}" id="book-page-card">
              <div class="book-page-scroll" id="book-page-scroll" style="font-size:${state.bookFontSize}px;">
                ${curIdx === 0 ? `<h1 class="book-cover-title">${esc(doc.title)}</h1>` : ''}
                <div class="book-content">${formatBookHtml(pages[curIdx])}</div>
              </div>
              <div class="book-page-meta">
                <span>${esc(doc.title.slice(0, 28))}${doc.title.length > 28 ? '…' : ''}</span>
                <span>${curIdx + 1} / ${total}</span>
              </div>
            </article>
          </div>
          <div class="book-pager">
            <div class="book-progress-track"><div class="book-progress-fill" style="width:${pct}%"></div></div>
            <div class="book-pager-row">
              <button class="btn small" id="book-prev" ${curIdx <= 0 ? 'disabled' : ''}>‹ Prev</button>
              <span class="book-page-indicator">Page ${curIdx + 1} of ${total}</span>
              <button class="btn small" id="book-next" ${curIdx >= total - 1 ? 'disabled' : ''}>Next ›</button>
            </div>
            ${total > 1 ? '<div class="book-swipe-hint">Swipe left or right to turn pages</div>' : ''}
          </div>
          <div class="book-print-all">
            <h1>${esc(doc.title)}</h1>
            <div class="book-content">${formatBookHtml(content)}</div>
          </div>
        </div>
      `;

      const goPage = (nextIdx, dir) => {
        if (nextIdx < 0 || nextIdx >= state.bookPages.length || nextIdx === state.bookPage) return;
        state.bookPage = nextIdx;
        state.bookTurnDir = dir;
        renderTranscriptPane();
      };
      document.getElementById('btn-print-book').addEventListener('click', () => window.print());
      document.getElementById('btn-close-book').addEventListener('click', () => { state.bookView = false; renderTranscriptPane(); });
      document.getElementById('book-prev').addEventListener('click', () => goPage(state.bookPage - 1, 'prev'));
      document.getElementById('book-next').addEventListener('click', () => goPage(state.bookPage + 1, 'next'));
      document.getElementById('book-font-dec').addEventListener('click', () => {
        state.bookFontSize = Math.max(13, state.bookFontSize - 1);
        localStorage.setItem('air-web-book-font', String(state.bookFontSize));
        renderTranscriptPane();
      });
      document.getElementById('book-font-inc').addEventListener('click', () => {
        state.bookFontSize = Math.min(24, state.bookFontSize + 1);
        localStorage.setItem('air-web-book-font', String(state.bookFontSize));
        renderTranscriptPane();
      });

      // Touch swipe with live drag follow + elastic snapback
      const stage = document.getElementById('book-stage');
      const card = document.getElementById('book-page-card');
      if (stage && card) {
        let startX = 0, startY = 0, startTime = 0, dx = 0, tracking = false, lockedHorizontal = false;
        stage.addEventListener('touchstart', (e) => {
          if (e.touches.length !== 1) return;
          startX = e.touches[0].clientX;
          startY = e.touches[0].clientY;
          startTime = Date.now();
          dx = 0;
          tracking = true;
          lockedHorizontal = false;
          card.style.transition = 'none';
        }, { passive: true });
        stage.addEventListener('touchmove', (e) => {
          if (!tracking || e.touches.length !== 1) return;
          const mx = e.touches[0].clientX - startX;
          const my = e.touches[0].clientY - startY;
          if (!lockedHorizontal) {
            if (Math.abs(my) > Math.abs(mx) && Math.abs(my) > 10) { tracking = false; card.style.transition = ''; return; }
            if (Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(my) * 1.2) lockedHorizontal = true;
            else return;
          }
          dx = mx;
          const atEdge = (dx > 0 && state.bookPage === 0) || (dx < 0 && state.bookPage >= state.bookPages.length - 1);
          const dragX = atEdge ? dx * 0.22 : dx * 0.85;
          const rot = Math.max(-4, Math.min(4, dragX * 0.015));
          card.style.transform = `translate3d(${dragX}px, 0, 0) rotate(${rot}deg)`;
          card.style.opacity = String(Math.max(0.55, 1 - Math.abs(dragX) / 420));
        }, { passive: true });
        stage.addEventListener('touchend', () => {
          if (!tracking) return;
          tracking = false;
          const dt = Math.max(1, Date.now() - startTime);
          const velocity = Math.abs(dx) / dt;
          const shouldTurn = lockedHorizontal && (Math.abs(dx) > 52 || (velocity > 0.45 && Math.abs(dx) > 24));
          if (shouldTurn && dx < 0 && state.bookPage < state.bookPages.length - 1) {
            card.style.transition = 'transform 0.16s ease-in, opacity 0.16s ease-in';
            card.style.transform = 'translate3d(-110%, 0, 0) rotate(-3deg)';
            card.style.opacity = '0.2';
            setTimeout(() => goPage(state.bookPage + 1, 'next'), 130);
          } else if (shouldTurn && dx > 0 && state.bookPage > 0) {
            card.style.transition = 'transform 0.16s ease-in, opacity 0.16s ease-in';
            card.style.transform = 'translate3d(110%, 0, 0) rotate(3deg)';
            card.style.opacity = '0.2';
            setTimeout(() => goPage(state.bookPage - 1, 'prev'), 130);
          } else {
            card.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease';
            card.style.transform = '';
            card.style.opacity = '';
          }
        }, { passive: true });
        stage.addEventListener('touchcancel', () => {
          tracking = false;
          card.style.transition = 'transform 0.22s ease, opacity 0.2s ease';
          card.style.transform = '';
          card.style.opacity = '';
        }, { passive: true });
      }
      return;
    }

    const lang = getLang();
    if (doc.originalContent == null && doc.content) {
      doc.originalContent = doc.content;
      saveJson(LS.docs, state.docs);
    }
    const kbBtnHtml = lang.itc
      ? `<button class="btn small ${state.manglishOn ? 'active' : ''}" id="btn-manglish">${ICON.pen} ${esc(lang.kbLabel)}</button>`
      : '';
    editorPane.innerHTML = `
      <div class="editor-head">
        <div class="editor-title" title="${esc(doc.title)}">${esc(doc.title)}</div>
        <button class="btn small ${state.segmentsMode ? 'active' : ''}" id="btn-segments">${ICON.clock} Segments</button>
        ${kbBtnHtml}
        <button class="btn small ${state.micListening ? 'listening' : ''}" id="btn-mic">${ICON.mic} ${state.micListening ? 'Stop' : 'Mic'}</button>
        <button class="btn small ${state.findOpen ? 'active' : ''}" id="btn-find">${ICON.search} Find</button>
        <div class="more-wrap">
          <button class="btn small" id="btn-more">${ICON.more} More</button>
          <div class="more-backdrop" id="more-backdrop" ${state.moreOpen ? '' : 'hidden'}></div>
          <div class="more-menu" id="more-menu" ${state.moreOpen ? '' : 'hidden'}>
            <div class="more-label">Document</div>
            <button id="m-rename"><span class="mi-ic">${ICON.pen}</span><span>Rename Transcript</span></button>
            <button id="m-find"><span class="mi-ic">${ICON.search}</span><span>Find in Transcript</span></button>
            <button id="m-copy"><span class="mi-ic">${ICON.copy}</span><span>Copy Full Text</span></button>
            <button id="m-new"><span class="mi-ic">${ICON.plus}</span><span>New Blank Transcript</span></button>
            <div class="more-sep"></div>
            <div class="more-label">History</div>
            ${state.undoText !== null ? `<button id="m-undo"><span class="mi-ic">${ICON.undo}</span><span>Undo AI Rewrite</span></button>` : ''}
            <button id="m-revert-original"><span class="mi-ic">${ICON.rotateCcw}</span><span>Revert to Original</span></button>
            <div class="more-sep"></div>
            <button id="m-delete" class="danger-item"><span class="mi-ic">${ICON.trash}</span><span>Delete Transcript</span></button>
          </div>
        </div>
        <button class="btn small ai-glow" id="btn-rewrite">${ICON.sparkle} AI Rewrite</button>
        <button class="btn small" id="btn-book">${ICON.book} Book</button>
        <button class="btn small primary" id="btn-export">${ICON.download} Export</button>
      </div>
      <div id="audio-slot"></div>
      <div class="aux-bar" id="find-bar" ${state.findOpen ? '' : 'hidden'}>
        <input type="text" id="find-input" placeholder="Find text…" style="flex:1;max-width:280px;">
        <button class="btn small" id="find-next">Find Next</button>
        <button class="btn small" id="find-close">Close</button>
      </div>
      <div class="aux-bar" id="ml-bar" hidden></div>
      <div class="editor-body" id="editor-body">
        ${state.segmentsMode
          ? `<div class="seg-list" id="seg-list"></div>`
          : `<textarea class="editor-textarea" id="editor-ta" style="font-size:${state.fontSize}px;" placeholder="Start typing in ${esc(lang.name)}…"></textarea>`}
        <div class="rewrite-overlay" id="rewrite-overlay" hidden>Rewriting selection into ${esc(lang.name)} book prose…</div>
      </div>
      <div class="editor-footer">
        <span id="word-stats">${words} words &nbsp; ${content.length} chars</span>
        <div class="font-btns">
          <button id="font-dec">A−</button>
          <button id="font-inc">A+</button>
        </div>
        <span class="shortcuts">${lang.itc ? `Space converts ${esc(lang.kbLabel)} · ` : ''}Select text for AI Rewrite · ${esc(lang.nativeName)}</span>
      </div>
      <nav class="mobile-dock" aria-label="Editor actions">
        <button class="dock-btn ${state.segmentsMode ? 'active' : ''}" id="dock-segments">${ICON.clock}<span>Sync</span></button>
        ${lang.itc ? `<button class="dock-btn ${state.manglishOn ? 'active' : ''}" id="dock-ml">${ICON.pen}<span>${esc(lang.kbLabel)}</span></button>` : ''}
        <button class="dock-btn ${state.micListening ? 'listening' : ''}" id="dock-mic">${ICON.mic}<span>${state.micListening ? 'Stop' : 'Mic'}</span></button>
        <button class="dock-btn dock-ai" id="dock-ai">${ICON.sparkle}<span>Rewrite</span></button>
        <button class="dock-btn" id="dock-book">${ICON.book}<span>Book</span></button>
        <button class="dock-btn" id="dock-more">${ICON.more}<span>More</span></button>
      </nav>
    `;

    // Wire buttons
    document.getElementById('btn-segments').addEventListener('click', () => {
      state.segmentsMode = !state.segmentsMode;
      renderTranscriptPane();
      if (state.segmentsMode) loadMatchingAudioForSegments(doc.title);
    });
    document.getElementById('btn-manglish')?.addEventListener('click', () => {
      state.manglishOn = !state.manglishOn;
      state.manglishSuggestions = [];
      renderTranscriptPane();
    });
    document.getElementById('btn-mic').addEventListener('click', toggleMic);
    document.getElementById('btn-find').addEventListener('click', () => {
      state.findOpen = !state.findOpen;
      document.getElementById('find-bar').hidden = !state.findOpen;
      if (state.findOpen) document.getElementById('find-input').focus();
    });
    document.getElementById('find-close').addEventListener('click', () => {
      state.findOpen = false;
      document.getElementById('find-bar').hidden = true;
    });
    document.getElementById('find-next').addEventListener('click', () => {
      const q = document.getElementById('find-input').value;
      const ta = document.getElementById('editor-ta');
      if (!q || !ta) return;
      const start = ta.selectionEnd || 0;
      let idx = ta.value.toLowerCase().indexOf(q.toLowerCase(), start);
      if (idx === -1) idx = ta.value.toLowerCase().indexOf(q.toLowerCase(), 0);
      if (idx >= 0) {
        ta.focus();
        ta.setSelectionRange(idx, idx + q.length);
      } else {
        toast('No matches found', 'accent');
      }
    });
    document.getElementById('btn-more').addEventListener('click', (e) => {
      e.stopPropagation();
      state.moreOpen = !state.moreOpen;
      document.getElementById('more-menu').hidden = !state.moreOpen;
      const mb = document.getElementById('more-backdrop');
      if (mb) mb.hidden = !state.moreOpen;
    });
    const closeMore = () => {
      state.moreOpen = false;
      const m = document.getElementById('more-menu'); if (m) m.hidden = true;
      const mb = document.getElementById('more-backdrop'); if (mb) mb.hidden = true;
    };
    document.getElementById('more-backdrop')?.addEventListener('click', closeMore);
    document.getElementById('m-rename')?.addEventListener('click', () => {
      closeMore();
      renameTranscriptByKey(state.activeKey);
    });
    document.getElementById('m-find')?.addEventListener('click', () => {
      closeMore();
      if (state.segmentsMode) { state.segmentsMode = false; renderTranscriptPane(); }
      state.findOpen = true;
      const fb = document.getElementById('find-bar'); if (fb) fb.hidden = false;
      document.getElementById('find-input')?.focus();
    });
    document.getElementById('dock-segments')?.addEventListener('click', () => document.getElementById('btn-segments')?.click());
    document.getElementById('dock-ml')?.addEventListener('click', () => document.getElementById('btn-manglish')?.click());
    document.getElementById('dock-mic')?.addEventListener('click', () => document.getElementById('btn-mic')?.click());
    document.getElementById('dock-ai')?.addEventListener('click', () => document.getElementById('btn-rewrite')?.click());
    document.getElementById('dock-book')?.addEventListener('click', () => document.getElementById('btn-book')?.click());
    document.getElementById('dock-more')?.addEventListener('click', (e) => {
      e.stopPropagation();
      document.getElementById('btn-more')?.click();
    });
    document.getElementById('m-copy').addEventListener('click', async () => {
      closeMore();
      await navigator.clipboard.writeText(doc.content || '');
      toast('Copied to clipboard', 'green');
    });
    document.getElementById('m-undo')?.addEventListener('click', () => {
      closeMore();
      doc.content = state.undoText;
      state.undoText = null;
      saveDocLater(doc);
      renderTranscriptPane();
    });
    document.getElementById('m-revert-original')?.addEventListener('click', () => {
      closeMore();
      const orig = doc.originalContent;
      if (orig == null) return toast('No original transcription saved yet');
      if (orig === doc.content) return toast('Already showing the original transcription');
      if (!confirm('Revert to the original first transcription?\nAll changes will be replaced.')) return;
      state.undoText = doc.content;
      doc.content = orig;
      saveDocLater(doc);
      renderTranscriptPane();
      toast('Reverted to original transcription ✓', 'green');
    });
    document.getElementById('m-new').addEventListener('click', () => {
      closeMore();
      const title = prompt('New transcript title:', `Note_${new Date().toISOString().slice(0, 10)}`);
      if (title && title.trim()) createLocalDoc(title.trim(), '');
    });
    document.getElementById('m-delete').addEventListener('click', () => { closeMore(); deleteActiveTranscript(); });
    document.getElementById('btn-rewrite').addEventListener('click', () => {
      if (state.segmentsMode) {
        state.segmentsMode = false;
        renderTranscriptPane();
      }
      runAiRewrite();
    });
    document.getElementById('btn-book').addEventListener('click', () => {
      state.bookView = true;
      state.bookPage = 0;
      state.bookTurnDir = '';
      renderTranscriptPane();
    });
    document.getElementById('btn-export').addEventListener('click', () => openExportModal(doc));
    document.getElementById('font-dec').addEventListener('click', () => {
      state.fontSize = Math.max(13, state.fontSize - 1);
      localStorage.setItem(LS.fontSize, String(state.fontSize));
      const ta = document.getElementById('editor-ta');
      if (ta) ta.style.fontSize = `${state.fontSize}px`;
    });
    document.getElementById('font-inc').addEventListener('click', () => {
      state.fontSize = Math.min(28, state.fontSize + 1);
      localStorage.setItem(LS.fontSize, String(state.fontSize));
      const ta = document.getElementById('editor-ta');
      if (ta) ta.style.fontSize = `${state.fontSize}px`;
    });

    if (state.segmentsMode) {
      state.segments = parseSegments(content);
      const list = document.getElementById('seg-list');
      list.innerHTML = state.segments.map((s, i) => {
        const spkClass = s.speakerIdx ? `spk-${((s.speakerIdx - 1) % 4) + 1}` : '';
        const headHtml = (s.speaker || s.label)
          ? `<div class="seg-head">
               ${s.speaker ? `<span class="seg-speaker ${spkClass}">${esc(s.speaker)}</span>` : '<span></span>'}
               ${s.label ? `<span class="seg-time">${esc(s.label)}</span>` : ''}
             </div>`
          : '';
        const isHeadingSeg = /^#{1,3}\s+/.test(s.text.trim()) && !s.speaker;
        const displayText = isHeadingSeg ? s.text.trim().replace(/^#{1,3}\s+/, '') : s.text;
        return `<div class="seg-card" data-idx="${i}" data-start="${s.startMs}" style="animation-delay:${Math.min(i * 22, 160)}ms">
          ${headHtml}
          <div class="seg-text ${isHeadingSeg ? 'seg-heading' : ''}">${formatInlineSafe(displayText).replace(/\n/g, '<br/>')}</div>
        </div>`;
      }).join('') || '<div class="lib-empty">No segments yet.</div>';
      const totalSegs = Math.max(1, state.segments.length);
      list.querySelectorAll('.seg-card').forEach(el => {
        el.addEventListener('click', () => {
          const idx = parseInt(el.dataset.idx, 10);
          document.querySelectorAll('.seg-card').forEach((c, ci) => c.classList.toggle('active', ci === idx));
          const audio = document.getElementById('seg-audio');
          const start = parseInt(el.dataset.start, 10);
          if (audio) {
            if (start >= 0) {
              audio.currentTime = start / 1000;
              audio.play().catch(() => {});
            } else if (audio.duration > 0) {
              audio.currentTime = (idx / totalSegs) * audio.duration;
              audio.play().catch(() => {});
            }
          }
        });
      });
    } else {
      const ta = document.getElementById('editor-ta');
      ta.value = content;
      ta.addEventListener('input', (e) => handleEditorInput(e, doc));
    }
  }

  document.addEventListener('click', () => {
    if (state.moreOpen) {
      state.moreOpen = false;
      const menu = document.getElementById('more-menu');
      if (menu) menu.hidden = true;
      const mb = document.getElementById('more-backdrop');
      if (mb) mb.hidden = true;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (!state.bookView || modalLayer.innerHTML) return;
    if (e.key === 'ArrowRight' && state.bookPage < state.bookPages.length - 1) {
      state.bookPage++;
      state.bookTurnDir = 'next';
      renderTranscriptPane();
    } else if (e.key === 'ArrowLeft' && state.bookPage > 0) {
      state.bookPage--;
      state.bookTurnDir = 'prev';
      renderTranscriptPane();
    }
  });

  async function loadMatchingAudioForSegments(title) {
    const slot = document.getElementById('audio-slot');
    if (!slot) return;
    const norm = cleanTitle(title).toLowerCase();
    const match = state.remoteAudio.find(a => cleanTitle(a.title).toLowerCase() === norm);
    if (!hasSync()) {
      slot.innerHTML = `<div class="seg-empty-audio"><span>Connect Cloud Sync in Settings to play linked audio alongside segments.</span></div>`;
      return;
    }
    if (!match) {
      slot.innerHTML = `<div class="seg-empty-audio"><span>No linked audio recording found for this transcript.</span></div>`;
      return;
    }
    slot.innerHTML = `<div class="audio-player-bar"><span style="font-size:12px;color:var(--text-secondary);">Loading audio…</span></div>`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const resp = await fetch(`${syncBase()}/file?id=${encodeURIComponent(match.id)}`, {
        headers: { 'X-API-Key': state.settings.syncKey },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
      state.audioUrl = URL.createObjectURL(blob);
      const curSlot = document.getElementById('audio-slot');
      if (!curSlot || !state.segmentsMode) return;
      curSlot.innerHTML = `<div class="audio-player-bar"><audio id="seg-audio" controls playsinline src="${state.audioUrl}"></audio></div>`;
      const audio = document.getElementById('seg-audio');
      let lastActive = -1;
      audio.addEventListener('timeupdate', () => {
        const ms = audio.currentTime * 1000;
        const dur = (audio.duration || 0) * 1000;
        const hasTs = state.segments.some(s => s.startMs >= 0);
        let activeIdx = -1;
        if (hasTs) {
          for (let i = 0; i < state.segments.length; i++) {
            if (state.segments[i].startMs >= 0 && state.segments[i].startMs <= ms) activeIdx = i;
          }
        } else if (dur > 0 && state.segments.length) {
          activeIdx = Math.min(state.segments.length - 1, Math.floor((ms / dur) * state.segments.length));
        }
        if (activeIdx !== lastActive) {
          lastActive = activeIdx;
          const cards = document.querySelectorAll('.seg-card');
          cards.forEach((c, idx) => c.classList.toggle('active', idx === activeIdx));
          if (activeIdx >= 0 && cards[activeIdx]) {
            cards[activeIdx].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        }
      });
    } catch (err) {
      clearTimeout(timer);
      const curSlot = document.getElementById('audio-slot');
      if (!curSlot) return;
      const msg = err?.name === 'AbortError' ? 'Audio request timed out.' : 'Could not load linked audio.';
      curSlot.innerHTML = `<div class="seg-empty-audio"><span>${esc(msg)}</span><button class="btn small" id="seg-audio-retry" style="height:28px;padding:0 10px;font-size:11.5px;">Retry</button></div>`;
      document.getElementById('seg-audio-retry')?.addEventListener('click', () => loadMatchingAudioForSegments(title));
    }
  }

  function saveDocLater(doc) {
    doc.size = (doc.content || '').length;
    doc.updatedAt = Date.now();
    doc.synced = false;
    const stats = document.getElementById('word-stats');
    if (stats) {
      const words = doc.content.trim() ? doc.content.trim().split(/\s+/).length : 0;
      stats.textContent = `${words} words   ${doc.content.length} chars`;
    }
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => {
      saveJson(LS.docs, state.docs);
      renderLibrary();
      if (hasSync()) pushDoc(doc);
    }, 900);
  }

  // Phonetic transliteration (adapts to selected language)
  async function fetchManglish(word) {
    const lang = getLang();
    if (!lang.itc) return [];
    const clean = word.trim();
    if (!/^[A-Za-z]+$/.test(clean)) return [];
    const k = `${lang.itc}|${clean.toLowerCase()}`;
    if (state.manglishCache.has(k)) return state.manglishCache.get(k);
    try {
      const resp = await fetch(`https://inputtools.google.com/request?text=${encodeURIComponent(clean)}&itc=${encodeURIComponent(lang.itc)}&num=5&cp=0&cs=1&ie=utf-8&oe=utf-8&app=airecorder`);
      if (!resp.ok) return [];
      const data = await resp.json();
      const out = (data?.[0] === 'SUCCESS' && data?.[1]?.[0]?.[1]) || [];
      if (out.length) state.manglishCache.set(k, out);
      return out;
    } catch { return []; }
  }

  function renderMlBar(doc) {
    const bar = document.getElementById('ml-bar');
    if (!bar) return;
    if (!state.manglishOn || !state.manglishSuggestions.length) {
      bar.hidden = true;
      bar.innerHTML = '';
      return;
    }
    bar.hidden = false;
    bar.innerHTML = state.manglishSuggestions.map(w => `<button class="ml-chip" type="button" data-w="${esc(w)}">${esc(w)}</button>`).join('');
    bar.querySelectorAll('.ml-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const ta = document.getElementById('editor-ta');
        const r = state.manglishRange;
        if (!ta || !r) return;
        const rep = btn.dataset.w + ' ';
        ta.value = ta.value.slice(0, r.start) + rep + ta.value.slice(r.end);
        ta.selectionStart = ta.selectionEnd = r.start + rep.length;
        doc.content = ta.value;
        state.manglishWord = '';
        state.manglishSuggestions = [];
        renderMlBar(doc);
        ta.focus();
        saveDocLater(doc);
      });
    });
  }

  let mlTimer = null;
  function handleEditorInput(e, doc) {
    const ta = e.target;
    doc.content = ta.value;
    saveDocLater(doc);
    const lang = getLang();
    if (!state.manglishOn || !lang.itc) return;
    const cursor = ta.selectionStart;
    if (e.inputType === 'insertText' && e.data === ' ' && cursor >= 2 && /[A-Za-z]/.test(ta.value[cursor - 2])) {
      let s = cursor - 1;
      while (s > 0 && /[A-Za-z]/.test(ta.value[s - 1])) s--;
      const latin = ta.value.slice(s, cursor - 1);
      const cached = state.manglishCache.get(`${lang.itc}|${latin.toLowerCase()}`);
      if (cached?.length) {
        ta.value = ta.value.slice(0, s) + cached[0] + ta.value.slice(cursor - 1);
        ta.selectionStart = ta.selectionEnd = s + cached[0].length + 1;
        doc.content = ta.value;
        state.manglishSuggestions = [];
        renderMlBar(doc);
        saveDocLater(doc);
        return;
      }
      fetchManglish(latin).then(list => {
        if (list.length && ta.value.slice(s, cursor - 1) === latin) {
          const top = list[0];
          const delta = top.length - latin.length;
          const pos = ta.selectionStart;
          ta.value = ta.value.slice(0, s) + top + ta.value.slice(cursor - 1);
          ta.selectionStart = ta.selectionEnd = pos + (pos >= cursor - 1 ? delta : 0);
          doc.content = ta.value;
          saveDocLater(doc);
        }
      });
      return;
    }
    let s = cursor;
    while (s > 0 && /[A-Za-z]/.test(ta.value[s - 1])) s--;
    const word = ta.value.slice(s, cursor);
    if (word) {
      state.manglishWord = word;
      state.manglishRange = { start: s, end: cursor };
      clearTimeout(mlTimer);
      mlTimer = setTimeout(async () => {
        const list = await fetchManglish(word);
        if (state.manglishWord === word) {
          state.manglishSuggestions = list;
          renderMlBar(doc);
        }
      }, 60);
    } else {
      state.manglishWord = '';
      state.manglishSuggestions = [];
      renderMlBar(doc);
    }
  }

  // Voice Typing
  function toggleMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return toast('Voice typing requires Chrome, Edge, or Safari.', 'red');
    if (state.micListening) {
      state.micListening = false;
      try { state.voiceRec?.stop(); } catch {}
      renderTranscriptPane();
      return;
    }
    const lang = getLang();
    const rec = new SR();
    rec.lang = lang.locale;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (ev) => {
      const ta = document.getElementById('editor-ta');
      const doc = state.docs[state.activeKey];
      if (!ta || !doc) return;
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) {
          const text = ev.results[i][0].transcript.trim();
          if (!text) continue;
          const s = ta.selectionStart;
          const e = ta.selectionEnd;
          const pad = s > 0 && !/\s/.test(ta.value[s - 1]) ? ' ' : '';
          const ins = pad + text + ' ';
          ta.value = ta.value.slice(0, s) + ins + ta.value.slice(e);
          ta.selectionStart = ta.selectionEnd = s + ins.length;
          doc.content = ta.value;
          saveDocLater(doc);
        }
      }
    };
    rec.onerror = (ev) => toast(`Mic error: ${ev.error}`, 'red');
    rec.onend = () => { if (state.micListening) { try { rec.start(); } catch {} } };
    state.voiceRec = rec;
    state.micListening = true;
    rec.start();
    renderTranscriptPane();
  }

  // Gemini helper
  async function callGemini(parts, maxTokens = 8192) {
    const keys = (state.settings.geminiKeys || []).map(k => k.trim()).filter(Boolean);
    if (!keys.length) {
      openSettings();
      throw new Error('Add your Gemini API key in Settings first.');
    }
    const payload = JSON.stringify({
      contents: [{ parts }],
      generationConfig: { temperature: 0.1, maxOutputTokens: maxTokens },
    });
    let lastErr = null;
    for (const key of keys) {
      for (const model of GEMINI_MODELS) {
        try {
          const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
          });
          if (!resp.ok) {
            const errTxt = await resp.text();
            lastErr = new Error(`${model} HTTP ${resp.status}: ${errTxt.slice(0, 140)}`);
            if ([401, 403, 429].includes(resp.status)) break;
            continue;
          }
          const json = await resp.json();
          const cand = json.candidates?.[0];
          if (cand?.finishReason === 'MAX_TOKENS') {
            lastErr = new Error(`${model}: output truncated (MAX_TOKENS)`);
            continue;
          }
          const out = (cand?.content?.parts || [])
            .filter(p => !p.thought && typeof p.text === 'string')
            .map(p => p.text)
            .join('')
            .trim();
          if (out) return out;
        } catch (e) { lastErr = e; }
      }
    }
    throw lastErr || new Error('Gemini request failed');
  }

  function splitRewriteChunks(text, maxChars = 3200) {
    const clean = String(text || '').trim();
    if (clean.length <= maxChars) return [clean];
    const paras = clean.split(/\n{2,}/);
    const chunks = [];
    let cur = '';
    for (const raw of paras) {
      const p = raw.trim();
      if (!p) continue;
      if ((cur ? cur.length + 2 : 0) + p.length <= maxChars) {
        cur = cur ? `${cur}\n\n${p}` : p;
        continue;
      }
      if (cur) { chunks.push(cur); cur = ''; }
      if (p.length <= maxChars) cur = p;
      else {
        for (let i = 0; i < p.length; i += maxChars) chunks.push(p.slice(i, i + maxChars));
      }
    }
    if (cur) chunks.push(cur);
    return chunks.length ? chunks : [clean];
  }

  function confirmFullRewriteWeb() {
    const isMac = /Mac/i.test(navigator.platform);
    const undoShortcut = isMac ? '⌘ + Z' : 'Ctrl + Z';
    return new Promise((resolve) => {
      modalLayer.innerHTML = `
        <div class="modal-backdrop" id="bd-rw-warn">
          <div class="modal" style="max-width:460px;">
            <div class="modal-head"><h3>Rewrite entire transcript?</h3><button class="btn small" id="rw-x">Close</button></div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:12px;">
              <p style="margin:0;font-size:14px;line-height:1.55;">No text is selected, so the <strong>entire transcription</strong> will be rewritten into smooth book narrative. Every detail, name, date, and remark will be preserved without omitting anything.</p>
              <p style="margin:0;font-size:13px;color:var(--text-secondary);">You can reverse this anytime with <strong>${undoShortcut}</strong> (Undo) or <strong>More → Undo AI Rewrite</strong>.</p>
              <div style="padding:10px 12px;border-radius:10px;background:var(--accent-soft);border:1px solid var(--accent-container);font-size:12.5px;color:var(--text-secondary);">
                <strong style="color:var(--accent);">Hint:</strong> You can select a specific part of the conversation to rewrite only that section.
              </div>
            </div>
            <div class="modal-foot">
              <button class="btn" id="rw-cancel">Cancel</button>
              <button class="btn primary" id="rw-go">Rewrite Entire Transcript</button>
            </div>
          </div>
        </div>
      `;
      const finish = (ok) => { modalLayer.innerHTML = ''; resolve(ok); };
      document.getElementById('rw-x').addEventListener('click', () => finish(false));
      document.getElementById('rw-cancel').addEventListener('click', () => finish(false));
      document.getElementById('rw-go').addEventListener('click', () => finish(true));
      document.getElementById('bd-rw-warn').addEventListener('click', (e) => { if (e.target.id === 'bd-rw-warn') finish(false); });
    });
  }

  async function runAiRewrite() {
    const ta = document.getElementById('editor-ta');
    const doc = state.docs[state.activeKey];
    if (!ta || !doc) return;
    let s = Math.min(ta.selectionStart, ta.selectionEnd);
    let e = Math.max(ta.selectionStart, ta.selectionEnd);
    let selected = ta.value.slice(s, e).trim();
    let isFullDoc = false;
    if (!selected) {
      if (!ta.value.trim()) return toast('This transcript is empty.', 'red');
      const ok = await confirmFullRewriteWeb();
      if (!ok) return;
      isFullDoc = true;
      s = 0;
      e = ta.value.length;
      selected = ta.value.trim();
    }
    const overlay = document.getElementById('rewrite-overlay');
    overlay.hidden = false;
    try {
      const lang = getLang();
      let rewritten = '';
      if (!isFullDoc) {
        const before = ta.value.slice(Math.max(0, s - 450), s);
        const after = ta.value.slice(e, e + 250);
        const prompt = `Rewrite ONLY <<<SELECTED>>> into seamless first-person ${lang.name} book prose.\n- Remove Q&A framing and speaker labels.\n- Preserve every fact, name, place, date, and detail without omitting anything.\n- ${lang.scriptRule}\n- Return ONLY the rewritten ${lang.name} text.\n\nBEFORE: ${before || '(start)'}\n<<<SELECTED>>>\n${selected}\n<<<END>>>\nAFTER: ${after || '(end)'}`;
        rewritten = await callGemini([{ text: prompt }], Math.min(16384, Math.max(2048, selected.length * 4)));
      } else {
        const chunks = splitRewriteChunks(selected, 2600);
        const parts = [];
        for (let i = 0; i < chunks.length; i++) {
          const chunk = chunks[i];
          const before = i === 0 ? '' : String(parts[i - 1] || chunks[i - 1]).slice(-450);
          const after = i === chunks.length - 1 ? '' : String(chunks[i + 1]).slice(0, 250);
          const prompt = `Rewrite ONLY <<<SELECTED>>> into seamless first-person ${lang.name} book prose.\n- CRITICAL — ZERO OMISSION: Preserve 100% of every fact, detail, event, anecdote, name, relationship, place, date, number, quote, and even minor/passing remarks. Do NOT summarize, condense, shorten, skip, or drop ANY information.\n- Remove filler sounds, stutters, speaker labels (**${lang.speaker} 1:**, etc.), and Q&A framing while keeping the full richness and content intact.\n- Match tone and continuity with BEFORE and AFTER without repeating them.\n- ${lang.scriptRule}\n- Return ONLY the rewritten ${lang.name} text.\n\nBEFORE: ${before || '(start)'}\n<<<SELECTED>>>\n${chunk}\n<<<END>>>\nAFTER: ${after || '(end)'}`;
          const out = await callGemini([{ text: prompt }], Math.min(16384, Math.max(2048, chunk.length * 4)));
          if (!out || !out.trim() || (chunk.length >= 180 && out.trim().length < Math.floor(chunk.length * 0.35))) {
            throw new Error(`Incomplete response for part ${i + 1} of ${chunks.length} — original kept safe`);
          }
          parts.push(out.trim());
        }
        rewritten = parts.join('\n\n');
      }
      if (selected.length >= 180 && rewritten.trim().length < Math.floor(selected.length * 0.35)) {
        throw new Error('AI Rewrite returned incomplete text — original kept safe.');
      }
      state.undoText = ta.value;
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(s, e);
      let okExec = false;
      try { okExec = document.execCommand('insertText', false, rewritten); } catch {}
      if (!okExec) {
        ta.value = ta.value.slice(0, s) + rewritten + ta.value.slice(e);
      }
      ta.selectionStart = s;
      ta.selectionEnd = isFullDoc ? s : s + rewritten.length;
      doc.content = ta.value;
      saveDocLater(doc);
      toast(isFullDoc ? 'Entire transcript rewritten (Ctrl+Z / Undo to revert)' : 'Rewritten (Ctrl+Z / More → Undo AI Rewrite to revert)', 'green');
    } catch (err) {
      toast(err.message || 'AI Rewrite failed', 'red');
    } finally {
      overlay.hidden = true;
    }
  }

  // Recordings
  async function openRecording(id) {
    closeDrawer();
    const rec = state.remoteAudio.find(a => a.id === id);
    if (!rec) return;
    state.activeType = 'recording';
    state.activeKey = id;
    renderLibrary();
    editorPane.innerHTML = `
      <div class="rec-detail">
        <div class="rec-head">
          <div class="rec-icon">${ICON.mic}</div>
          <div class="rec-info">
            <h2>${esc(rec.title)}</h2>
            <p>${esc(String(rec.kind || '').toUpperCase())} · ${fmtSize(rec.size)} · ${esc(fmtDate(rec.updated_at))}</p>
          </div>
        </div>
        <div class="rec-player" id="rec-player">Loading audio…</div>
        <div class="rec-actions">
          <button class="btn primary" id="btn-transcribe">${ICON.sparkle} Transcribe with Gemini</button>
          <button class="btn" id="btn-rename-rec">${ICON.pen} Rename</button>
          <button class="btn danger" id="btn-del-rec">${ICON.trash} Delete</button>
        </div>
      </div>
    `;
    document.getElementById('btn-transcribe').addEventListener('click', () => transcribeRemote(rec));
    document.getElementById('btn-rename-rec').addEventListener('click', () => renameRecordingById(rec.id));
    document.getElementById('btn-del-rec').addEventListener('click', () => deleteRecordingById(rec.id));
    try {
      const resp = await fetch(`${syncBase()}/file?id=${encodeURIComponent(rec.id)}`, {
        headers: { 'X-API-Key': state.settings.syncKey },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      if (state.activeType !== 'recording' || state.activeKey !== rec.id) return;
      if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
      state.audioUrl = URL.createObjectURL(blob);
      const rp = document.getElementById('rec-player');
      if (rp) rp.innerHTML = `<audio controls playsinline src="${state.audioUrl}"></audio>`;
    } catch (e) {
      const rp = document.getElementById('rec-player');
      if (rp) rp.textContent = `Could not load audio: ${e.message}`;
    }
  }

  function blobToBase64(blob) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result).split(',')[1] || '');
      fr.onerror = rej;
      fr.readAsDataURL(blob);
    });
  }

  async function transcribeRemote(rec) {
    showBusy(`Downloading & transcribing "${rec.title}"…`);
    try {
      const resp = await fetch(`${syncBase()}/file?id=${encodeURIComponent(rec.id)}`, {
        headers: { 'X-API-Key': state.settings.syncKey },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      if (blob.size > 18 * 1024 * 1024) {
        throw new Error('File exceeds 18 MB browser inline limit — transcribe on Android or Desktop app.');
      }
      const lang = getLang();
      const b64 = await blobToBase64(blob);
      const text = await callGemini([
        { inline_data: { mime_type: `audio/${rec.kind === 'm4a' ? 'mp4' : rec.kind || 'mpeg'}`, data: b64 } },
        { text: `Transcribe this audio verbatim into accurate ${lang.name} with [MM:SS] timestamps and speaker turns (**${lang.speaker} 1:**, etc.). ${lang.scriptRule} Output ONLY the transcript.` },
      ], 16384);
      createLocalDoc(rec.title, text);
      toast('Transcription complete', 'green');
    } catch (err) {
      toast(err.message || 'Transcription failed', 'red');
    } finally {
      hideBusy();
    }
  }

  // Import / Scan (Audio, Image OCR, PDF OCR, TXT)
  document.getElementById('import-input').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const first = files[0];
    if (first.type.startsWith('text/') || /\.(txt|md)$/i.test(first.name)) {
      const txt = await first.text();
      createLocalDoc(first.name.replace(/\.[^.]+$/, ''), txt);
      return;
    }
    if (first.type.startsWith('audio/') || first.type === 'video/mp4') {
      if (first.size > 18 * 1024 * 1024) return toast('Audio exceeds 18 MB browser limit — use Android/Desktop app.', 'red');
      showBusy(`Transcribing "${first.name}"…`);
      try {
        const lang = getLang();
        const b64 = await blobToBase64(first);
        const text = await callGemini([
          { inline_data: { mime_type: first.type || 'audio/mpeg', data: b64 } },
          { text: `Transcribe this audio verbatim into accurate ${lang.name} with [MM:SS] timestamps and speaker turns (**${lang.speaker} 1:**, etc.). ${lang.scriptRule} Output ONLY the transcript.` },
        ], 16384);
        createLocalDoc(first.name.replace(/\.[^.]+$/, ''), text);
        toast('Transcription complete', 'green');
      } catch (err) { toast(err.message, 'red'); }
      finally { hideBusy(); }
      return;
    }
    // Images or PDF → OCR in selected language
    const lang = getLang();
    const pages = [];
    try {
      for (let i = 0; i < files.length; i++) {
        showBusy(`Scanning page ${i + 1} of ${files.length} with ${lang.name} OCR…`);
        const b64 = await blobToBase64(files[i]);
        const text = await callGemini([
          { inline_data: { mime_type: files[i].type || 'image/jpeg', data: b64 } },
          { text: `Extract ALL readable text from this document/page into clean ${lang.name}. ${lang.scriptRule} Output ONLY the extracted text.` },
        ], 16384);
        if (text) pages.push(text.trim());
      }
      const title = files.length === 1 ? first.name.replace(/\.[^.]+$/, '') : `OCR_${new Date().toISOString().slice(0, 10)}`;
      createLocalDoc(title, pages.join('\n\n'));
      toast(`OCR extracted ${pages.length} page(s)`, 'green');
    } catch (err) { toast(err.message, 'red'); }
    finally { hideBusy(); }
  });

  function createLocalDoc(title, content) {
    const clean = cleanTitle(title);
    const key = clean.toLowerCase();
    state.docs[key] = {
      title: clean,
      content,
      size: content.length,
      updatedAt: Date.now(),
      synced: false,
      loaded: true,
      cloudId: state.docs[key]?.cloudId || null,
    };
    saveJson(LS.docs, state.docs);
    state.view = 'transcripts';
    openTranscript(key);
    if (hasSync()) pushDoc(state.docs[key]);
  }

  async function deleteActiveTranscript() {
    if (!state.activeKey) return;
    await deleteTranscriptByKey(state.activeKey);
  }

  // Modals
  function showBusy(text) {
    modalLayer.innerHTML = `<div class="modal-backdrop"><div class="modal" style="width:300px;padding:26px;text-align:center;gap:12px;"><div class="spinner"></div><div>${esc(text)}</div></div></div>`;
  }
  function hideBusy() { modalLayer.innerHTML = ''; }

  function openSettings() {
    let selectedAccent = localStorage.getItem(LS.accent) || 'purple';
    modalLayer.innerHTML = `
      <div class="modal-backdrop" id="bd-settings">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>Settings <span class="ver-pill" style="vertical-align:middle;margin-left:6px;">v${APP_VERSION}</span></h3>
            <button class="btn small" id="set-x">Close</button>
          </div>
          <div class="modal-body">
            <div class="security-note">Keys are stored only in this browser's <code>localStorage</code> and never sent to GitHub.</div>
            <div class="field">
              <label>Region &amp; Language <small>(sets transcription, keyboard, voice mic, AI Rewrite &amp; OCR)</small></label>
              <select id="set-lang">
                ${LANGUAGES.map(l => `<option value="${l.code}" ${(state.settings.language || 'ml') === l.code ? 'selected' : ''}>${esc(l.name)} — ${esc(l.nativeName)} (${esc(l.region)})${l.kbLabel ? ` · ${esc(l.kbLabel)}` : ''}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>Theme Color</label>
              <div class="accent-swatches">
                ${Object.entries(ACCENT_PALETTES).map(([k, p]) => `
                  <button type="button" class="accent-swatch ${selectedAccent === k ? 'active' : ''}" data-acc="${k}" title="${p.label}" style="background:${p.dark[0]};"></button>
                `).join('')}
              </div>
            </div>
            <div class="field">
              <label>Gemini API Keys <small>(one per line)</small></label>
              <textarea id="set-gemini" rows="3" placeholder="Paste Gemini API key(s)…">${esc((state.settings.geminiKeys || []).join('\n'))}</textarea>
            </div>
            <div class="field">
              <label>Cloud Sync Server URL <small>(use https://)</small></label>
              <input type="url" id="set-url" placeholder="https://your-server/air-sync" value="${esc(state.settings.syncUrl || '')}" />
            </div>
            <div class="field">
              <label>Cloud Sync API Key</label>
              <input type="password" id="set-key" placeholder="Paste sync API key…" value="${esc(state.settings.syncKey || '')}" />
            </div>
            <div style="display:flex;align-items:center;gap:10px;">
              <button class="btn small" id="set-test">Test Connection</button>
              <span id="set-test-msg" style="font-size:12px;color:var(--text-secondary);"></span>
            </div>
            <label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;color:var(--text-secondary);line-height:1.45;cursor:pointer;margin-top:4px;">
              <input type="checkbox" id="set-consent" ${state.settings.consentAccepted ? 'checked' : ''} style="margin-top:2px;accent-color:var(--accent);" />
              <span>I agree to store these settings in my browser's <code>localStorage</code> and send content I choose directly to Google Gemini / my sync server. See <a href="../legal/privacy.html" target="_blank" rel="noopener noreferrer" style="color:var(--accent);text-decoration:underline;">Privacy</a> &amp; <a href="../legal/terms.html" target="_blank" rel="noopener noreferrer" style="color:var(--accent);text-decoration:underline;">Terms</a>.</span>
            </label>
          </div>
          <div class="modal-foot">
            <button class="btn danger" id="set-clear" style="margin-right:auto;">Clear Keys</button>
            <button class="btn" id="set-cancel">Cancel</button>
            <button class="btn primary" id="set-save">Save Settings</button>
          </div>
        </div>
      </div>
    `;
    const close = () => { modalLayer.innerHTML = ''; };
    document.getElementById('set-x').addEventListener('click', close);
    document.getElementById('set-cancel').addEventListener('click', close);
    document.getElementById('bd-settings').addEventListener('click', (e) => { if (e.target.id === 'bd-settings') close(); });
    modalLayer.querySelectorAll('.accent-swatch').forEach(sw => {
      sw.addEventListener('click', () => {
        selectedAccent = sw.dataset.acc;
        applyAccent(selectedAccent);
        modalLayer.querySelectorAll('.accent-swatch').forEach(x => x.classList.toggle('active', x === sw));
      });
    });
    document.getElementById('set-test').addEventListener('click', async () => {
      const url = document.getElementById('set-url').value.trim().replace(/\/+$/, '');
      const key = document.getElementById('set-key').value.trim();
      const msg = document.getElementById('set-test-msg');
      if (!url || !key) { msg.textContent = 'Enter both URL and API key.'; return; }
      if (url.startsWith('http://') && location.protocol === 'https:') { msg.textContent = 'Use https:// (blocked on HTTPS page).'; return; }
      msg.textContent = 'Testing…';
      try {
        const resp = await fetch(`${url}/list?since=0`, { headers: { 'X-API-Key': key } });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const d = await resp.json();
        msg.textContent = `Connected (${(d.files || []).length} files)`;
        msg.style.color = 'var(--green)';
      } catch (e) {
        msg.textContent = `Failed: ${e.message}`;
        msg.style.color = 'var(--red)';
      }
    });
    document.getElementById('set-clear').addEventListener('click', () => {
      if (!confirm('Clear all saved API keys and sync credentials from this browser?')) return;
      state.settings = { geminiKeys: [], syncUrl: '', syncKey: '' };
      saveJson(LS.settings, state.settings);
      setCloudBadge('not connected', '');
      close();
      toast('Cleared saved keys', 'accent');
    });
    document.getElementById('set-save').addEventListener('click', () => {
      const url = document.getElementById('set-url').value.trim().replace(/\/+$/, '');
      if (url && url.startsWith('http://') && location.protocol === 'https:') {
        return toast('Sync URL must start with https://', 'red');
      }
      const keys = document.getElementById('set-gemini').value.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
      const syncKey = document.getElementById('set-key').value.trim();
      const consentAccepted = Boolean(document.getElementById('set-consent')?.checked);
      if ((keys.length || url || syncKey) && !consentAccepted) {
        return toast('Please tick the storage & privacy consent box before saving keys.', 'red');
      }
      const lang = document.getElementById('set-lang').value || 'ml';
      state.settings = {
        geminiKeys: [...new Set(keys)],
        syncUrl: url,
        syncKey,
        language: lang,
        consentAccepted,
      };
      state.manglishSuggestions = [];
      state.manglishCache.clear();
      const langObj = getLang();
      state.manglishOn = Boolean(langObj.itc);
      saveJson(LS.settings, state.settings);
      updateLangBadge();
      close();
      toast(`Settings saved (${langObj.name} · ${langObj.region}${langObj.kbLabel ? ' · ' + langObj.kbLabel : ''})`, 'green');
      if (state.activeType === 'transcript' && state.activeKey) renderTranscriptPane();
      if (hasSync()) syncNow(false);
    });
  }

  function openMergeModal() {
    closeDrawer();
    const docs = Object.values(state.docs).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (docs.length < 2) return toast('Need at least 2 transcripts to merge.', 'red');
    const order = [];
    modalLayer.innerHTML = `
      <div class="modal-backdrop" id="bd-merge">
        <div class="modal">
          <div class="modal-head"><h3>Merge Documents</h3><button class="btn small" id="mg-x">Close</button></div>
          <div class="modal-body">
            <div class="field">
              <label>Merged Document Title</label>
              <input type="text" id="mg-title" value="Merged_${new Date().toISOString().slice(0, 10)}" />
            </div>
            <div class="merge-list" id="mg-list">
              ${docs.map(d => `<div class="merge-item" data-title="${esc(d.title)}"><span>${esc(d.title)}</span><span class="merge-order"></span></div>`).join('')}
            </div>
          </div>
          <div class="modal-foot">
            <button class="btn" id="mg-cancel">Cancel</button>
            <button class="btn primary" id="mg-go" disabled>Merge (0)</button>
          </div>
        </div>
      </div>
    `;
    const close = () => { modalLayer.innerHTML = ''; };
    document.getElementById('mg-x').addEventListener('click', close);
    document.getElementById('mg-cancel').addEventListener('click', close);
    document.getElementById('bd-merge').addEventListener('click', (e) => { if (e.target.id === 'bd-merge') close(); });
    modalLayer.querySelectorAll('.merge-item').forEach(el => {
      el.addEventListener('click', () => {
        const t = el.dataset.title;
        const i = order.indexOf(t);
        if (i >= 0) order.splice(i, 1); else order.push(t);
        modalLayer.querySelectorAll('.merge-item').forEach(item => {
          const idx = order.indexOf(item.dataset.title);
          item.classList.toggle('selected', idx >= 0);
          item.querySelector('.merge-order').textContent = idx >= 0 ? `#${idx + 1}` : '';
        });
        const go = document.getElementById('mg-go');
        go.disabled = order.length < 2;
        go.textContent = `Merge (${order.length})`;
      });
    });
    document.getElementById('mg-go').addEventListener('click', async () => {
      const title = document.getElementById('mg-title').value.trim() || 'Merged';
      close();
      showBusy('Merging documents…');
      try {
        const parts = [];
        for (const t of order) {
          const d = state.docs[t.toLowerCase()];
          if (!d) continue;
          if (d.cloudId && !d.loaded && hasSync()) {
            const resp = await fetch(`${syncBase()}/file?id=${encodeURIComponent(d.cloudId)}`, {
              headers: { 'X-API-Key': state.settings.syncKey },
            });
            if (resp.ok) { d.content = await resp.text(); d.loaded = true; }
          }
          parts.push(`## ${d.title}\n\n${(d.content || '').trim()}`);
        }
        saveJson(LS.docs, state.docs);
        createLocalDoc(title, parts.join('\n\n---\n\n'));
        toast(`Merged ${parts.length} documents`, 'green');
      } catch (e) { toast(`Merge failed: ${e.message}`, 'red'); }
      finally { hideBusy(); }
    });
  }

  function openExportModal(doc) {
    modalLayer.innerHTML = `
      <div class="modal-backdrop" id="bd-exp">
        <div class="modal" style="width:400px;">
          <div class="modal-head"><h3>Export Document</h3><button class="btn small" id="ex-x">Close</button></div>
          <div class="modal-body">
            <button class="export-choice" id="ex-pdf"><strong>Print-Ready PDF</strong><small>Opens clean Malayalam print / Save as PDF</small></button>
            <button class="export-choice" id="ex-doc"><strong>Editable Word (.doc)</strong><small>Opens in Microsoft Word or Google Docs</small></button>
            <button class="export-choice" id="ex-txt"><strong>Plain Text (.txt)</strong><small>UTF-8 Malayalam text file</small></button>
          </div>
        </div>
      </div>
    `;
    const close = () => { modalLayer.innerHTML = ''; };
    const dl = (blob, name) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    document.getElementById('ex-x').addEventListener('click', close);
    document.getElementById('bd-exp').addEventListener('click', (e) => { if (e.target.id === 'bd-exp') close(); });
    document.getElementById('ex-txt').addEventListener('click', () => {
      dl(new Blob([doc.content || ''], { type: 'text/plain;charset=utf-8' }), `${cleanTitle(doc.title)}.txt`);
      close();
    });
    document.getElementById('ex-doc').addEventListener('click', () => {
      const paras = (doc.content || '').split(/\n\n+/).map(p => `<p>${esc(p).replace(/\n/g, '<br/>')}</p>`).join('');
      const html = `<html><head><meta charset="utf-8"><title>${esc(doc.title)}</title></head><body style="font-family:'Noto Sans Malayalam',Arial,sans-serif;line-height:1.7;"><h1>${esc(doc.title)}</h1>${paras}</body></html>`;
      dl(new Blob(['\ufeff', html], { type: 'application/msword' }), `${cleanTitle(doc.title)}.doc`);
      close();
    });
    document.getElementById('ex-pdf').addEventListener('click', () => {
      close();
      state.bookView = true;
      renderTranscriptPane();
      setTimeout(() => window.print(), 150);
    });
  }

  // Initial render
  renderLibrary();
  renderEmpty();
  if (hasSync()) syncNow(true);
})();
