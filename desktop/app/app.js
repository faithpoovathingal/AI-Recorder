const APP_VERSION = '1.2.0';
const root = document.getElementById('root');
const _roleParams = new URLSearchParams(location.search);
const IS_EDITOR_DECK = _roleParams.get('role') === 'editor';
const IS_CLEAN_OUT = _roleParams.get('clean') === '1';
if (IS_EDITOR_DECK) document.body.classList.add('dual-editor-deck');
if (IS_CLEAN_OUT) document.body.classList.add('dual-fullscreen-out');

let state = {
  files: [],
  active: null,
  dirty: false,
  saveTimer: null,
  view: 'recordings',
  searchQuery: '',
  currentAudio: null,
  playerApi: null,
  settings: { playbackSpeed: 1, geminiApiKey: '', language: 'ml', autoDualMonitor: true },
  glossary: [],
  drawerOpen: false,
  editorMode: 'text', // 'text' | 'segments'
  segments: [],
  onLanguageChanged: null,
  onBookLanguageChanged: null,
  dual: { active: false, displayCount: 1, swapped: false, autoDual: true, displays: [] },
  dualRemoteActive: null,
  dualBookMode: false,
  bookApi: null,
  liveBookTimer: null,
};

// ---------- Region & Language registry (mirrors desktop/languages.js) ----------
const DESKTOP_LANGUAGES = [
  { code: 'ml', name: 'Malayalam', region: 'India', nativeName: 'മലയാളം', locale: 'ml-IN', itc: 'ml-t-i0-und', kbLabel: 'Manglish' },
  { code: 'en', name: 'English', region: 'Global', nativeName: 'English', locale: 'en-US', itc: null, kbLabel: null },
  { code: 'hi', name: 'Hindi', region: 'India', nativeName: 'हिन्दी', locale: 'hi-IN', itc: 'hi-t-i0-und', kbLabel: 'Hinglish' },
  { code: 'ta', name: 'Tamil', region: 'India', nativeName: 'தமிழ்', locale: 'ta-IN', itc: 'ta-t-i0-und', kbLabel: 'Tanglish' },
  { code: 'kn', name: 'Kannada', region: 'India', nativeName: 'ಕನ್ನಡ', locale: 'kn-IN', itc: 'kn-t-i0-und', kbLabel: 'Kanglish' },
  { code: 'te', name: 'Telugu', region: 'India', nativeName: 'తెలుగు', locale: 'te-IN', itc: 'te-t-i0-und', kbLabel: 'Tenglish' },
  { code: 'bn', name: 'Bengali', region: 'India', nativeName: 'বাংলা', locale: 'bn-IN', itc: 'bn-t-i0-und', kbLabel: 'Banglish' },
  { code: 'mr', name: 'Marathi', region: 'India', nativeName: 'मराठी', locale: 'mr-IN', itc: 'mr-t-i0-und', kbLabel: 'Marathi-En' },
  { code: 'gu', name: 'Gujarati', region: 'India', nativeName: 'ગુજરાતી', locale: 'gu-IN', itc: 'gu-t-i0-und', kbLabel: 'Gujlish' },
  { code: 'pa', name: 'Punjabi', region: 'India', nativeName: 'ਪੰਜਾਬੀ', locale: 'pa-IN', itc: 'pa-t-i0-und', kbLabel: 'Punjabi-En' },
  { code: 'zh', name: 'Chinese (Simplified)', region: 'China', nativeName: '简体中文', locale: 'zh-CN', itc: 'zh-t-i0-pinyin', kbLabel: 'Pinyin' },
  { code: 'ja', name: 'Japanese', region: 'Japan', nativeName: '日本語', locale: 'ja-JP', itc: 'ja-t-i0-und', kbLabel: 'Romaji' },
  { code: 'ko', name: 'Korean', region: 'Korea', nativeName: '한국어', locale: 'ko-KR', itc: null, kbLabel: null },
  { code: 'ar', name: 'Arabic', region: 'Middle East', nativeName: 'العربية', locale: 'ar-SA', itc: 'ar-t-i0-und', kbLabel: 'Arabizi' },
  { code: 'fr', name: 'French', region: 'France', nativeName: 'Français', locale: 'fr-FR', itc: null, kbLabel: null },
  { code: 'es', name: 'Spanish', region: 'Spain / LatAm', nativeName: 'Español', locale: 'es-ES', itc: null, kbLabel: null },
  { code: 'de', name: 'German', region: 'Germany', nativeName: 'Deutsch', locale: 'de-DE', itc: null, kbLabel: null },
  { code: 'pt', name: 'Portuguese', region: 'Brazil / Portugal', nativeName: 'Português', locale: 'pt-BR', itc: null, kbLabel: null },
  { code: 'it', name: 'Italian', region: 'Italy', nativeName: 'Italiano', locale: 'it-IT', itc: null, kbLabel: null },
  { code: 'ru', name: 'Russian', region: 'Russia', nativeName: 'Русский', locale: 'ru-RU', itc: 'ru-t-i0-und', kbLabel: 'Translit' },
];

const translitCache = new Map();

function getActiveLang() {
  const code = String(state?.settings?.language || 'ml').toLowerCase();
  return DESKTOP_LANGUAGES.find(l => l.code === code) || DESKTOP_LANGUAGES[0];
}

async function fetchTranslitCandidates(word, lang) {
  if (!lang?.itc || !word || !/^[A-Za-z]{1,40}$/.test(word)) return [];
  const key = `${lang.itc}|${word.toLowerCase()}`;
  if (translitCache.has(key)) return translitCache.get(key);
  const local = (lang.code === 'ml' && window.Manglish) ? window.Manglish.getCandidates(word) : [];
  try {
    const res = await window.air.manglishSuggest(word);
    if (res && res.ok && Array.isArray(res.candidates) && res.candidates.length) {
      const merged = [];
      const seen = new Set();
      for (const c of [...res.candidates, ...local]) {
        if (c && !seen.has(c)) { seen.add(c); merged.push(c); }
      }
      const out = merged.slice(0, 6);
      translitCache.set(key, out);
      return out;
    }
  } catch {}
  return local;
}

// ---------- icon set (Lucide-style stroke icons) ----------
const ICON = {
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/></svg>',
  cpu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18.5V22"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 13h6M9 17h6"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8M21 3v5h-5"/></svg>',
  edit2: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/></svg>',
  play: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M5.2 2.5v11l9-5.5z"/></svg>',
  pause: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="3" y="2" width="3.6" height="12" rx="1"/><rect x="9.4" y="2" width="3.6" height="12" rx="1"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/></svg>',
  history: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>',
  rotateCcw: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11"/></svg>',
  monitors: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="12" height="9" rx="1.5"/><rect x="10" y="10" width="12" height="9" rx="1.5"/><path d="M6 16h2M14 22h4"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10h14l-4-4M17 14H3l4 4"/></svg>',
  printer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
};

root.innerHTML = `
  <div class="topbar">
    <div class="logo">
      <svg class="app-logo-mark" width="28" height="28" viewBox="0 0 256 256" aria-hidden="true">
        <defs>
          <linearGradient id="air-bar-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" class="logo-stop-top"/>
            <stop offset="100%" class="logo-stop-bot"/>
          </linearGradient>
        </defs>
        <rect class="logo-bg" x="4" y="4" width="248" height="248" rx="58"/>
        <rect class="logo-bar" x="44"  y="90" width="24" height="76"  rx="12" fill="url(#air-bar-grad)"/>
        <rect class="logo-bar" x="80"  y="62" width="24" height="132" rx="12" fill="url(#air-bar-grad)"/>
        <rect class="logo-bar" x="116" y="40" width="24" height="176" rx="12" fill="url(#air-bar-grad)"/>
        <rect class="logo-bar" x="152" y="70" width="24" height="116" rx="12" fill="url(#air-bar-grad)"/>
        <rect class="logo-bar" x="188" y="98" width="24" height="60"  rx="12" fill="url(#air-bar-grad)"/>
      </svg>
      <span><b>AI</b> Recorder Companion</span>
      <span class="ver-pill" title="Companion App version">v${APP_VERSION}</span>
    </div>
    <div class="cloud-badge" id="cloud-badge">connecting…</div>
    <button class="lang-badge" id="lang-badge" title="Change Region &amp; Language"></button>
    <button class="btn small dual-btn" id="btn-dual" title="Dual Monitor Studio (auto-uses bigger screen for Editor)">${ICON.monitors}<span>Dual</span></button>
    <button class="btn small" id="btn-dual-swap" style="display:none;" title="Swap Library and Editor monitors">${ICON.swap}<span>Swap</span></button>
    <button class="btn small" id="btn-sync">${ICON.refresh} Sync</button>
    <button class="btn small" id="btn-settings" title="Settings">${ICON.settings} Settings</button>
    <button class="theme-toggle" id="theme-toggle" title="Toggle light / dark mode" aria-label="Toggle theme"></button>
  </div>
  <div class="body-row">
    <div class="library">
      <div class="lib-tabs">
        <button class="tab active" data-view="recordings">Recordings</button>
        <button class="tab" data-view="transcripts">Transcripts</button>
      </div>
      <div class="lib-search">
        <input type="text" id="lib-search" placeholder="Search files…">
      </div>
      <div class="lib-actions">
        <button class="btn small primary" id="btn-record-new" title="Record audio directly from your microphone">${ICON.mic} Record</button>
        <button class="btn small" id="btn-import" style="flex:1;justify-content:center;" title="Import PDF, DOCX, TXT, or Book Photo(s) with OCR">${ICON.doc} Import</button>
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

function updateLangBadge() {
  if (!langBadge) return;
  const lang = getActiveLang();
  const shortName = lang.name.replace(/\s*\(.*?\)\s*/g, '').trim();
  langBadge.innerHTML = `${ICON.globe}<span>${escapeHtml(shortName)}</span><span class="lang-region">· ${escapeHtml(lang.region)}</span>`;
  langBadge.title = `Region & Language: ${lang.name} (${lang.region}${lang.kbLabel ? ' · ' + lang.kbLabel : ''}) — click to change`;
  const btnImport = document.getElementById('btn-import');
  if (btnImport) btnImport.title = `Import PDF, DOCX, TXT, or Book Photo(s) with ${lang.name} OCR`;
}
if (langBadge) langBadge.onclick = () => openSettingsModal();
updateLangBadge();

// ---------- theme (light/dark + 6 accent colors matching Android) ----------
const SUN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5 5l1.6 1.6M17.4 17.4L19 19M19 5l-1.6 1.6M6.6 17.4L5 19"/></svg>';
const MOON_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/></svg>';

const ACCENT_PALETTES = {
  purple:  { label: 'Purple',  dark: ['#B69DFF', '#9A7EF7', '#4B3A78', 'rgba(182, 157, 255, 0.13)'], light: ['#6D3FD1', '#5B32B8', '#EBDDFF', 'rgba(109, 63, 209, 0.10)'] },
  blue:    { label: 'Blue',    dark: ['#60A5FA', '#3B82F6', '#1E3A5F', 'rgba(96, 165, 250, 0.14)'],  light: ['#2563EB', '#1D4ED8', '#DBEAFE', 'rgba(37, 99, 235, 0.10)'] },
  teal:    { label: 'Teal',    dark: ['#2DD4BF', '#14B8A6', '#134E4A', 'rgba(45, 212, 191, 0.14)'],  light: ['#0D9488', '#0F766E', '#CCFBF1', 'rgba(13, 148, 136, 0.10)'] },
  emerald: { label: 'Emerald', dark: ['#34D399', '#10B981', '#14532D', 'rgba(52, 211, 153, 0.14)'],  light: ['#059669', '#047857', '#D1FAE5', 'rgba(5, 150, 105, 0.10)'] },
  amber:   { label: 'Amber',   dark: ['#FBBF24', '#F59E0B', '#583B0B', 'rgba(251, 191, 36, 0.14)'],  light: ['#D97706', '#B45309', '#FEF3C7', 'rgba(217, 119, 6, 0.10)'] },
  rose:    { label: 'Rose',    dark: ['#FB7185', '#F43F5E', '#5C1B29', 'rgba(251, 113, 133, 0.14)'], light: ['#E11D48', '#BE123C', '#FFE4E6', 'rgba(225, 29, 72, 0.10)'] },
};

function applyAccent(key) {
  const k = ACCENT_PALETTES[key] ? key : 'purple';
  const theme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  const [accent, deep, container, soft] = ACCENT_PALETTES[k][theme];
  const st = document.documentElement.style;
  st.setProperty('--accent', accent);
  st.setProperty('--accent-deep', deep);
  st.setProperty('--accent-container', container);
  st.setProperty('--accent-soft', soft);
  try { localStorage.setItem('accentColor', k); } catch {}
}

// ---------- Dual Monitor Studio UI helpers ----------
function renderDualDeckPane() {
  if (IS_EDITOR_DECK || !state.dual.active) return;
  const active = state.dualRemoteActive;
  const editorDisp = (state.dual.displays || []).find(d => String(d.role).startsWith('Editor')) || state.dual.displays?.[0];
  const dispLabel = editorDisp ? `${editorDisp.width}×${editorDisp.height}` : 'Second Screen';
  const title = active?.name ? active.name.replace(/\.[^.]+$/, '') : '';
  const isTxt = Boolean(active?.name && /\.txt$/i.test(active.name));

  editorPane.innerHTML = `
    <div class="dual-deck">
      <div class="dual-deck-badge">${ICON.monitors} Dual Monitor Studio Active</div>
      <div class="dual-deck-card">
        <div class="dual-deck-screen-tag">Editor Display · ${escapeHtml(dispLabel)}</div>
        ${active
          ? `<h2>${escapeHtml(title)}</h2>
             <p class="dual-deck-meta">${isTxt ? 'Transcript open on the bigger screen for comfortable reading &amp; editing.' : 'Audio recording open on the bigger screen.'}</p>
             <div class="dual-deck-actions">
               <button class="btn small primary" id="dd-focus">${ICON.monitors} Focus Editor</button>
               ${isTxt ? `<button class="btn small" id="dd-book">${ICON.book} Book View</button>` : ''}
               ${isTxt ? `<button class="btn small" id="dd-export">${ICON.download} Export DOCX + PDF</button>` : ''}
             </div>`
          : `<h2>Select a file on the left</h2>
             <p class="dual-deck-meta">Any transcript or recording you click here opens full-size on the bigger monitor — just like Premiere Pro.</p>`}
      </div>
      <div class="dual-deck-foot">
        ${state.dual.displayCount >= 2 ? `<button class="btn small" id="dd-swap">${ICON.swap} Swap Screens</button>` : ''}
        <button class="btn small" id="dd-exit">Merge Back to 1 Screen</button>
      </div>
    </div>`;

  editorPane.querySelector('#dd-focus')?.addEventListener('click', () => window.air.dualSend({ type: 'focus-editor' }));
  editorPane.querySelector('#dd-book')?.addEventListener('click', () => {
    if (!active || !isTxt) return;
    enterDualBookMode(active);
  });
  editorPane.querySelector('#dd-export')?.addEventListener('click', () => window.air.dualSend({ type: 'do-export' }));
  editorPane.querySelector('#dd-swap')?.addEventListener('click', () => window.air.dualSwap());
  editorPane.querySelector('#dd-exit')?.addEventListener('click', () => window.air.dualToggle());
}

async function enterDualBookMode(file, initialText = null) {
  if (IS_EDITOR_DECK || !state.dual.active || !file) return;
  state.dualBookMode = true;
  state.dualRemoteActive = file;
  document.body.classList.remove('dual-library-deck');
  document.body.classList.add('dual-book-editor');
  await openFile(file);
  const ta = document.getElementById('editor');
  const txt = (typeof initialText === 'string') ? initialText : (ta ? ta.value : '');
  const bvBtn = document.getElementById('btn-book-view');
  if (bvBtn) {
    bvBtn.classList.add('dual-book-live');
    bvBtn.innerHTML = `${ICON.book} Book Live`;
    bvBtn.title = 'Live 3D Book View is open on the bigger screen — click to close';
  }
  window.air.dualSend({ type: 'dual-book-enter', file, text: txt });
}

function exitDualBookMode(notifyRemote = true) {
  if (IS_EDITOR_DECK) {
    if (state.bookApi) state.bookApi.close(notifyRemote);
    return;
  }
  state.dualBookMode = false;
  document.body.classList.remove('dual-book-editor');
  if (state.dual.active) {
    document.body.classList.add('dual-library-deck');
    renderDualDeckPane();
  }
  if (notifyRemote) {
    window.air.dualSend({ type: 'dual-book-exit' });
  }
}

function applyDualStatus(status) {
  if (!status) return;
  state.dual = status;
  const dualBtn = document.getElementById('btn-dual');
  const swapBtn = document.getElementById('btn-dual-swap');
  if (dualBtn) {
    dualBtn.classList.toggle('active', Boolean(status.active));
    dualBtn.querySelector('span').textContent = status.active
      ? (IS_EDITOR_DECK ? 'Editor Display' : 'Dual: ON')
      : (status.displayCount >= 2 ? 'Dual Ready' : 'Dual');
    dualBtn.title = status.active
      ? 'Dual Monitor Studio active — click to merge back to 1 window'
      : (status.displayCount >= 2
          ? `${status.displayCount} monitors detected — click to split Library & Editor`
          : 'Connect a second monitor to auto-enable Dual Monitor Studio');
  }
  if (swapBtn) {
    swapBtn.style.display = (status.active && status.displayCount >= 2) ? '' : 'none';
  }
  if (!IS_EDITOR_DECK) {
    if (!status.active) {
      state.dualBookMode = false;
      document.body.classList.remove('dual-book-editor');
      document.body.classList.remove('dual-library-deck');
    } else if (!state.dualBookMode) {
      document.body.classList.add('dual-library-deck');
      renderDualDeckPane();
    }
  }
}

document.getElementById('btn-dual')?.addEventListener('click', async () => {
  const res = await window.air.dualToggle?.();
  if (res && !res.ok && res.reason === 'single-display') {
    toast('Connect a 2nd monitor (or use Settings → Dual Monitor → Preview Split)', 'green');
  }
});
document.getElementById('btn-dual-swap')?.addEventListener('click', () => window.air.dualSwap?.());

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('theme-toggle');
  if (btn) btn.innerHTML = theme === 'dark' ? SUN_ICON : MOON_ICON;
  let acc = state?.settings?.accentColor || 'purple';
  try { acc = state?.settings?.accentColor || localStorage.getItem('accentColor') || 'purple'; } catch {}
  applyAccent(acc);
}
(function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch {}
  applyTheme(saved === 'light' ? 'light' : 'dark');
})();
document.getElementById('theme-toggle').onclick = () => {
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try { localStorage.setItem('theme', next); } catch {}
  window.air.dualSend?.({ type: 'settings-changed', settings: state.settings, theme: next });
};

// ---------- helpers ----------
function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3600);
}
function fmtSize(b) {
  if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
  if (b >= 1024) return (b / 1024).toFixed(0) + ' KB';
  return b + ' B';
}
function fmtDate(ms) {
  return new Date(ms).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function fmtT(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m + ':' + String(s).padStart(2, '0');
}
function escapeHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function normDir(p) {
  return String(p || '').replace(/[\\/]+$/, '').toLowerCase();
}
function findAudioTwin(base) {
  return state.files.find(x =>
    (x.dir.includes('Recordings') || x.dir.includes('recordings')) &&
    /\.(m4a|mp3|wav|aac|ogg|flac)$/i.test(x.name) &&
    x.name.replace(/\.[^.]+$/, '') === base
  );
}
function findTranscriptTwin(base) {
  return state.files.find(x =>
    (x.dir.includes('Transcripts') || x.dir.includes('From Phone')) &&
    x.name === base + '.txt'
  );
}

function stopActiveAudio() {
  if (state.currentAudio) {
    try {
      state.currentAudio.pause();
      state.currentAudio.src = '';
    } catch {}
    state.currentAudio = null;
  }
  state.playerApi = null;
}

// ---------- tabs & search ----------
document.querySelectorAll('.tab').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.view = btn.dataset.view;
    renderFileList();
    clearEditor();
  };
});

document.getElementById('lib-search').addEventListener('input', (e) => {
  state.searchQuery = e.target.value.trim().toLowerCase();
  renderFileList();
});

document.getElementById('btn-sync').onclick = async () => {
  toast('Syncing with cloud…');
  await window.air.cloudStatusNow();
  await refreshLibrary();
};

document.getElementById('btn-record-new')?.addEventListener('click', () => openDesktopRecorder());
document.getElementById('btn-import').onclick = async () => {
  const btn = document.getElementById('btn-import');
  const origHtml = btn.innerHTML;
  window.air.onOcrProgress((_, d) => {
    if (d && d.status) {
      btn.textContent = '⏳ Scanning…';
      cloudBadge.innerHTML = `<span style="color:var(--accent)">${escapeHtml(d.status)}</span>`;
    }
  });
  btn.disabled = true;
  const res = await window.air.importFile();
  btn.disabled = false;
  btn.innerHTML = origHtml;
  if (res.ok) {
    toast(`Imported: ${res.name}`, 'green');
    state.view = 'transcripts';
    document.querySelectorAll('.tab').forEach(b =>
      b.classList.toggle('active', b.dataset.view === 'transcripts'));
    await refreshLibrary();
    const imported = state.files.find(x => x.path === res.path);
    if (imported) openFile(imported);
  } else if (res.error) {
    toast('Import failed: ' + res.error, 'red');
  }
};

document.getElementById('btn-merge').onclick = openMergeModal;

function openMergeModal() {
  const transcripts = state.files.filter(f =>
    (f.dir.includes('Transcripts') || f.dir.includes('From Phone')) &&
    /\.txt$/i.test(f.name) && !/_segments\.json$/i.test(f.name)
  );
  if (transcripts.length < 2) return toast('Need at least 2 transcripts to merge');

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-card" style="width:500px;">
      <h2>Merge Chapters / Transcripts</h2>
      <div class="modal-field">
        <label>New Merged File Name</label>
        <input type="text" id="merge-title" placeholder="e.g. Chapter 1 - Complete">
      </div>
      <div class="modal-field">
        <label>Select files to combine (in order)</label>
        <div id="merge-list" style="max-height:240px;overflow-y:auto;border:1px solid var(--outline);border-radius:8px;padding:8px;">
          ${transcripts.map((f, i) => `
            <label style="display:flex;align-items:center;gap:8px;padding:5px 4px;cursor:pointer;font-weight:400;margin:0;">
              <input type="checkbox" class="merge-chk" value="${escapeHtml(f.path)}">
              <span>${escapeHtml(f.name.replace(/\.txt$/i, ''))}</span>
            </label>`).join('')}
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn" id="merge-cancel">Cancel</button>
        <button class="btn primary" id="merge-go">Merge Selected</button>
      </div>
    </div>`;
  document.body.appendChild(backdrop);
  backdrop.querySelector('#merge-cancel').onclick = () => backdrop.remove();
  backdrop.onclick = (e) => { if (e.target === backdrop) backdrop.remove(); };
  backdrop.querySelector('#merge-go').onclick = async () => {
    const paths = [...backdrop.querySelectorAll('.merge-chk:checked')].map(el => el.value);
    const newTitle = backdrop.querySelector('#merge-title').value.trim() || `Merged_${new Date().toISOString().slice(0, 10)}`;
    if (paths.length < 2) return toast('Select at least 2 files');
    const res = await window.air.mergeTranscripts({ paths, newTitle });
    backdrop.remove();
    if (res.ok) {
      toast(`Merged into ${res.name} ✓`, 'green');
      state.view = 'transcripts';
      document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.view === 'transcripts'));
      await refreshLibrary();
      const created = state.files.find(x => x.path === res.path);
      if (created) openFile(created);
    } else {
      toast('Merge failed: ' + res.error, 'red');
    }
  };
}

document.getElementById('btn-settings').onclick = openSettingsModal;

async function openSettingsModal() {
  const existingKeys = Array.isArray(state.settings.geminiApiKeys) && state.settings.geminiApiKeys.length
    ? state.settings.geminiApiKeys
    : (state.settings.geminiApiKey ? [state.settings.geminiApiKey] : []);
  let selectedAccent = state.settings.accentColor || 'purple';
  const appInfo = await window.air.getAppInfo?.().catch(() => ({ version: APP_VERSION })) || { version: APP_VERSION };

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-card settings-modal">
      <div class="settings-head">
        <div>
          <h2>Settings <span class="ver-pill" style="vertical-align:middle;margin-left:6px;">v${escapeHtml(appInfo.version || APP_VERSION)}</span></h2>
          <p class="settings-sub">Appearance, language, Gemini API keys, and cloud sync</p>
        </div>
        <button type="button" class="settings-close" id="set-close-x" aria-label="Close">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="settings-body">
        <div class="settings-section">
          <div class="settings-sec-title">Appearance</div>
          <div class="settings-inline-row">
            <div>
              <div class="settings-row-label">Theme Accent Color</div>
              <div class="settings-row-hint" id="set-accent-name">${escapeHtml(ACCENT_PALETTES[selectedAccent]?.label || 'Purple')}</div>
            </div>
            <div class="accent-swatches" id="set-accents">
              ${Object.entries(ACCENT_PALETTES).map(([k, p]) => `
                <button type="button" class="accent-swatch ${selectedAccent === k ? 'active' : ''}" data-accent="${k}" title="${p.label}" style="background:${p.dark[0]};"></button>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="settings-section">
          <div class="settings-sec-title">Language &amp; Playback</div>
          <div class="settings-grid-2">
            <div class="modal-field" style="margin:0;">
              <label for="set-language">Region &amp; Language</label>
              <select id="set-language">
                ${DESKTOP_LANGUAGES.map(l => `<option value="${l.code}" ${(state.settings.language || 'ml') === l.code ? 'selected' : ''}>${escapeHtml(l.name)} — ${escapeHtml(l.nativeName)} (${escapeHtml(l.region)}${l.kbLabel ? ' · ' + escapeHtml(l.kbLabel) : ''})</option>`).join('')}
              </select>
            </div>
            <div class="modal-field" style="margin:0;">
              <label for="set-speed">Playback Speed</label>
              <select id="set-speed">
                ${[0.75, 1, 1.25, 1.5, 2].map(v => `<option value="${v}" ${Number(state.settings.playbackSpeed || 1) === v ? 'selected' : ''}>${v}x</option>`).join('')}
              </select>
            </div>
          </div>
        </div>

        <div class="settings-section">
          <div class="settings-sec-head">
            <div class="settings-sec-title" style="margin:0;">Gemini API Keys</div>
            <button class="btn small settings-mini-btn" id="set-toggle-keys" type="button">Show</button>
          </div>
          <div class="modal-field" style="margin:8px 0 0;">
            <textarea id="set-api-keys" rows="3" placeholder="Paste one Gemini API key per line&#10;Auto-rotates to the next key if quota runs out" style="-webkit-text-security:disc;">${escapeHtml(existingKeys.join('\n'))}</textarea>
            <div class="settings-row-hint" id="set-key-count" style="margin-top:6px;">${existingKeys.length} key(s) configured · one per line, auto-rotates on quota</div>
          </div>
        </div>

        <div class="settings-section">
          <div class="settings-sec-title">Cloud Sync <span class="settings-opt">Optional</span></div>
          <div class="modal-field">
            <label for="set-sync-url">Server URL</label>
            <input type="text" id="set-sync-url" value="${escapeHtml(state.settings.syncServerUrl || '')}" placeholder="https://your-server/air-sync">
          </div>
          <div class="modal-field" style="margin:0;">
            <label for="set-sync-key">Sync API Key</label>
            <input type="password" id="set-sync-key" value="${escapeHtml(state.settings.syncApiKey || '')}" placeholder="Enter your sync API key">
          </div>
        </div>

        <div class="settings-section">
          <div class="settings-sec-title">Dual Monitor Studio</div>
          <div id="set-displays-list" class="displays-list"></div>
          <label class="settings-toggle-row" for="set-auto-dual">
            <div>
              <div class="settings-row-label" style="font-size:13px;">Auto-extend when a 2nd monitor connects</div>
              <div class="settings-row-hint">Automatically moves the Editor to the bigger screen (Premiere Pro style)</div>
            </div>
            <input type="checkbox" id="set-auto-dual" ${state.settings.autoDualMonitor !== false ? 'checked' : ''}>
          </label>
          <div class="dual-settings-actions">
            <button class="btn small settings-mini-btn" id="set-dual-toggle" type="button">${ICON.monitors} <span>${state.dual.active ? 'Merge to 1 Screen' : (state.dual.displayCount >= 2 ? 'Activate Dual Mode' : 'Preview Split')}</span></button>
            ${state.dual.displayCount >= 2 ? `<button class="btn small settings-mini-btn" id="set-dual-swap" type="button">${ICON.swap} Swap Screens</button>` : ''}
          </div>
        </div>

        <div class="settings-section about-section">
          <div class="about-row">
            <div>
              <div class="about-title">AI Recorder Companion <span class="ver-pill">v${escapeHtml(appInfo.version || APP_VERSION)}</span></div>
              <div class="settings-row-hint">Silent auto-updates enabled</div>
            </div>
            <button class="btn small settings-mini-btn" id="set-check-update" type="button">${ICON.refresh} Check Updates</button>
          </div>
          <div id="set-update-status" class="update-status-note" style="display:none;"></div>
          <div class="about-links">
            <button class="btn small settings-mini-btn" id="set-github" type="button">
              <svg viewBox="0 0 24 24" fill="currentColor" style="width:14px;height:14px;"><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.15-1.11-1.46-1.11-1.46-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.52 2.34 1.08 2.91.83.09-.65.35-1.08.63-1.33-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/></svg>
              GitHub · Faith Poovathingal
            </button>
            <button class="btn small coffee settings-mini-btn" id="set-coffee" type="button">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;"><path d="M17 8h1a4 4 0 0 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/></svg>
              Buy Me a Coffee
            </button>
          </div>
        </div>
      </div>

      <div class="settings-foot">
        <button class="btn" id="set-cancel">Cancel</button>
        <button class="btn primary" id="set-save">Save Changes</button>
      </div>
    </div>`;
  document.body.appendChild(backdrop);

  const cancelClose = () => {
    applyAccent(state.settings.accentColor || 'purple');
    backdrop.remove();
  };
  backdrop.querySelector('#set-close-x').onclick = cancelClose;

  // Populate Dual Monitor status inside Settings
  const dispListEl = backdrop.querySelector('#set-displays-list');
  const dualNow = await window.air.dualGetStatus?.().catch(() => state.dual) || state.dual;
  applyDualStatus(dualNow);
  if (dispListEl) {
    dispListEl.innerHTML = (dualNow.displays || []).map(d => `
      <div class="disp-row">
        <span class="disp-ic">${ICON.monitors}</span>
        <span class="disp-name">${escapeHtml(d.label)} <small>${d.width}×${d.height}</small></span>
        <span class="disp-role ${d.isBiggest ? 'big' : ''}">${escapeHtml(d.role)}</span>
      </div>`).join('') || '<div class="settings-row-hint">1 display detected</div>';
  }
  const setDualToggle = backdrop.querySelector('#set-dual-toggle');
  if (setDualToggle) {
    setDualToggle.onclick = async () => {
      const r = await window.air.dualToggle?.({ force: !dualNow.active && dualNow.displayCount < 2 });
      if (r?.status) applyDualStatus(r.status);
      cancelClose();
    };
  }
  backdrop.querySelector('#set-dual-swap')?.addEventListener('click', async () => {
    const r = await window.air.dualSwap?.();
    if (r?.status) applyDualStatus(r.status);
  });

  backdrop.querySelectorAll('.accent-swatch').forEach(sw => {
    sw.onclick = () => {
      selectedAccent = sw.dataset.accent;
      backdrop.querySelectorAll('.accent-swatch').forEach(el => el.classList.toggle('active', el === sw));
      const nm = backdrop.querySelector('#set-accent-name');
      if (nm) nm.textContent = ACCENT_PALETTES[selectedAccent]?.label || selectedAccent;
      applyAccent(selectedAccent);
    };
  });

  backdrop.querySelector('#set-github').onclick = () => window.air.openExternal('https://github.com/faithpoovathingal');
  backdrop.querySelector('#set-coffee').onclick = () => window.air.openExternal('https://buymeacoffee.com/faithpoovathingal');
  backdrop.querySelector('#set-check-update').onclick = async () => {
    const stEl = backdrop.querySelector('#set-update-status');
    stEl.style.display = 'block';
    stEl.textContent = 'Checking GitHub Releases…';
    const r = await window.air.checkUpdatesNow?.().catch(() => null);
    if (!r) {
      stEl.textContent = 'Could not check for updates right now.';
    } else if (r.status === 'dev') {
      stEl.textContent = `Running v${r.version} (auto-updates run in installed builds).`;
    } else if (r.status === 'up-to-date') {
      stEl.textContent = `You are on the latest version (v${r.version}) ✓`;
    } else if (r.status === 'available') {
      stEl.textContent = `Update v${r.latestVersion} available — downloading automatically…`;
    } else {
      stEl.textContent = `Update check failed: ${r.error || 'network error'}`;
    }
  };

  const taKeys = backdrop.querySelector('#set-api-keys');
  const toggleBtn = backdrop.querySelector('#set-toggle-keys');
  const countEl = backdrop.querySelector('#set-key-count');
  let masked = true;
  toggleBtn.onclick = () => {
    masked = !masked;
    taKeys.style.webkitTextSecurity = masked ? 'disc' : 'none';
    toggleBtn.textContent = masked ? 'Show' : 'Hide';
  };
  taKeys.addEventListener('input', () => {
    const cnt = taKeys.value.split(/[\r\n,]+/).map(s => s.trim()).filter(Boolean).length;
    countEl.textContent = `${cnt} custom key(s) configured`;
  });

  backdrop.querySelector('#set-cancel').onclick = () => {
    applyAccent(state.settings.accentColor || 'purple');
    backdrop.remove();
  };
  backdrop.onclick = (e) => {
    if (e.target === backdrop) {
      applyAccent(state.settings.accentColor || 'purple');
      backdrop.remove();
    }
  };
  backdrop.querySelector('#set-save').onclick = async () => {
    const geminiApiKeys = [...new Set(taKeys.value.split(/[\r\n,]+/).map(s => s.trim()).filter(Boolean))];
    const geminiApiKey = geminiApiKeys[0] || '';
    const playbackSpeed = parseFloat(backdrop.querySelector('#set-speed').value) || 1;
    const language = backdrop.querySelector('#set-language').value || 'ml';
    const syncServerUrl = backdrop.querySelector('#set-sync-url').value.trim();
    const syncApiKey = backdrop.querySelector('#set-sync-key').value.trim();
    const autoDualMonitor = Boolean(backdrop.querySelector('#set-auto-dual')?.checked);
    const prevLang = state.settings.language || 'ml';
    const res = await window.air.saveSettings({ geminiApiKeys, geminiApiKey, playbackSpeed, language, syncServerUrl, syncApiKey, accentColor: selectedAccent, autoDualMonitor });
    if (res.ok) {
      state.settings = res.settings;
      applyAccent(selectedAccent);
      if (state.currentAudio) state.currentAudio.playbackRate = playbackSpeed;
      updateLangBadge();
      window.air.dualSend?.({ type: 'settings-changed', settings: state.settings, theme: document.documentElement.getAttribute('data-theme') });
      if (prevLang !== language) {
        translitCache.clear();
        const nextLang = getActiveLang();
        state.onLanguageChanged?.(nextLang);
        state.onBookLanguageChanged?.(nextLang);
        toast(`Language switched to ${nextLang.name} (${nextLang.region})${nextLang.kbLabel ? ' · ' + nextLang.kbLabel : ''} ✓`, 'green');
      } else {
        toast(`Settings saved (${geminiApiKeys.length} key(s)) ✓`, 'green');
      }
    }
    backdrop.remove();
  };
}

// ---------- library ----------
async function refreshLibrary() {
  state.files = await window.air.listLocal();
  renderFileList();
}

function renderFileList() {
  fileListEl.innerHTML = '';
  const isAudioView = state.view === 'recordings';
  let files = state.files.filter(f => isAudioView
    ? (f.dir.includes('Recordings') || f.dir.includes('recordings')) &&
      /\.(m4a|mp3|wav|aac|ogg|flac|webm|opus)$/i.test(f.name)
    : (f.dir.includes('Transcripts') || f.dir.includes('From Phone')) &&
      /\.(txt|md)$/i.test(f.name) &&
      !/_segments\.json$/i.test(f.name));

  if (state.searchQuery) {
    files = files.filter(f => f.name.toLowerCase().includes(state.searchQuery));
  }

  if (!files.length) {
    fileListEl.innerHTML = `<div style="padding:24px 16px;color:var(--text-secondary);font-size:12.5px;text-align:center;line-height:1.7;">
      ${state.searchQuery
        ? 'No matching files.'
        : (isAudioView
          ? 'No recordings yet.<br>Click <b>Record</b> above or record on your phone.'
          : 'No transcripts yet.<br>Transcribe on the phone or click Import.')}
    </div>`;
    return;
  }

  for (const f of files) {
    const el = document.createElement('div');
    const isActive = state.active && state.active.path === f.path;
    el.className = 'file-item' + (isActive ? ' active' : '');
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    const isTxt = /\.txt$/i.test(f.name);
    const isAudio = /\.(m4a|mp3|wav|aac|ogg|flac|webm|opus)$/i.test(f.name);
    const base = f.name.replace(/\.[^.]+$/, '');
    const hasTxtTwin = isAudio && !!findTranscriptTwin(base);

    el.innerHTML = `
      <div class="file-item-main">
        <div class="fname">${escapeHtml(base)}</div>
        <div class="fmeta ${isTxt ? 'green' : ''}">
          ${isAudio ? (hasTxtTwin ? '✓ transcribed · ' : 'not transcribed · ') : (isTxt ? 'editable · ' : 'final · ')}
          ${fmtSize(f.size)} · ${fmtDate(f.mtime)}
        </div>
      </div>
      <div class="file-item-actions">
        <button type="button" class="row-act-btn row-rename" title="Rename" aria-label="Rename ${escapeHtml(base)}">${ICON.edit2}</button>
        <button type="button" class="row-act-btn danger row-delete" title="Delete" aria-label="Delete ${escapeHtml(base)}">${ICON.trash}</button>
      </div>`;
    el.onclick = () => {
      if (!IS_EDITOR_DECK && state.dual.active) {
        if (state.dualBookMode && !isAudio) {
          enterDualBookMode(f);
          return;
        }
        if (state.dualBookMode && isAudio) {
          exitDualBookMode(true);
        }
        state.dualRemoteActive = f;
        state.active = f;
        renderFileList();
        renderDualDeckPane();
        window.air.dualSend({ type: isAudio ? 'open-audio' : 'open-file', file: f });
        return;
      }
      isAudio ? openAudio(f) : openFile(f);
    };
    el.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
    };
    el.querySelector('.row-rename').onclick = async (e) => {
      e.stopPropagation();
      const newName = prompt(isAudio ? 'Rename recording (and its transcript) to:' : 'Rename transcript to:', base);
      if (!newName || !newName.trim() || newName.trim() === base) return;
      const res = await window.air.renameFile(f.path, newName.trim());
      if (!res || !res.ok) return toast(res?.error || 'Rename failed', 'red');
      const wasActive = state.active && state.active.path === f.path;
      await refreshLibrary();
      if (wasActive && res.path) {
        const updated = state.files.find(x => x.path === res.path);
        if (updated) isAudio ? openAudio(updated) : openFile(updated);
      }
      toast('Renamed ✓', 'green');
    };
    el.querySelector('.row-delete').onclick = async (e) => {
      e.stopPropagation();
      const msg = isAudio
        ? `Delete recording "${base}"?`
        : `Delete "${base}"?\nThis removes the transcript and any exported DOCX/PDF.`;
      if (!confirm(msg)) return;
      const wasActive = state.active && state.active.path === f.path;
      if (wasActive) clearTimeout(state.saveTimer);
      await window.air.deleteFile(f.path);
      if (wasActive) clearEditor();
      await refreshLibrary();
      toast('Deleted', 'green');
    };
    fileListEl.appendChild(el);
  }
}

// ---------- Live Audio Recorder Studio (M3 Expressive, mirrors Web & Android) ----------
const deskRec = {
  isRecording: false,
  isPaused: false,
  elapsedSec: 0,
  timerId: null,
  rafId: null,
  stream: null,
  mediaRecorder: null,
  audioCtx: null,
  analyser: null,
  chunks: [],
  blob: null,
  blobUrl: null,
  mimeType: 'audio/webm',
  ext: 'webm',
  title: '',
  bars: new Array(44).fill(0.08),
  lastSampleMs: 0,
  silentSinceMs: 0,
  micSilent: false,
  savedFile: null,
};

function fmtRecClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function cleanupDeskRecStream() {
  if (deskRec.timerId) { clearInterval(deskRec.timerId); deskRec.timerId = null; }
  if (deskRec.rafId) { cancelAnimationFrame(deskRec.rafId); deskRec.rafId = null; }
  if (deskRec.stream) {
    try { deskRec.stream.getTracks().forEach(t => t.stop()); } catch {}
    deskRec.stream = null;
  }
  if (deskRec.audioCtx) {
    try { deskRec.audioCtx.close(); } catch {}
    deskRec.audioCtx = null;
    deskRec.analyser = null;
  }
}

function pickDeskRecMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
  return candidates.find(m => MediaRecorder.isTypeSupported?.(m)) || '';
}

function drawDeskRecWaveform() {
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
  if (deskRec.isRecording && !deskRec.isPaused && deskRec.analyser && now - deskRec.lastSampleMs > 55) {
    deskRec.lastSampleMs = now;
    const data = new Uint8Array(deskRec.analyser.fftSize);
    deskRec.analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / data.length);
    const amp = Math.min(1, Math.max(0.06, rms * 4.5));
    deskRec.bars.push(amp);
    if (deskRec.bars.length > 44) deskRec.bars.shift();
    if (rms < 0.008) {
      if (!deskRec.silentSinceMs) deskRec.silentSinceMs = now;
      deskRec.micSilent = now - deskRec.silentSinceMs > 3000;
    } else {
      deskRec.silentSinceMs = 0;
      deskRec.micSilent = false;
    }
  }

  const styles = getComputedStyle(document.documentElement);
  const color = deskRec.micSilent
    ? (styles.getPropertyValue('--amber').trim() || '#FFC766')
    : deskRec.isRecording && !deskRec.isPaused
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
    const amp = deskRec.isRecording && !deskRec.isPaused
      ? (deskRec.bars[i] || 0.06)
      : deskRec.isPaused
        ? (deskRec.bars[i] || 0.06) * 0.65
        : 0.09 + 0.09 * (0.5 + 0.5 * Math.sin(t + i * 0.42));
    const bh = Math.max(5, amp * maxH * edge);
    const x = i * (barW + gap);
    ctx.globalAlpha = (deskRec.micSilent ? 0.55 : 0.92) * Math.max(0.35, edge);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, cy - bh / 2, barW, bh, barW / 2);
    else ctx.rect(x, cy - bh / 2, barW, bh);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (document.getElementById('rec-wave-canvas')) {
    deskRec.rafId = requestAnimationFrame(drawDeskRecWaveform);
  }
}

function openDesktopRecorder() {
  state.stopMic?.();
  stopActiveAudio();
  cleanupDeskRecStream();
  if (deskRec.blobUrl) { URL.revokeObjectURL(deskRec.blobUrl); deskRec.blobUrl = null; }
  deskRec.blob = null;
  deskRec.savedFile = null;
  deskRec.chunks = [];
  deskRec.elapsedSec = 0;
  deskRec.isRecording = false;
  deskRec.isPaused = false;
  deskRec.micSilent = false;
  deskRec.silentSinceMs = 0;
  deskRec.bars = new Array(44).fill(0.08);
  deskRec.title = `Recording_${new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '')}`;
  state.active = { isRecorder: true, path: '__recorder__' };
  renderFileList();
  renderDesktopRecorderPane();
}

async function startDesktopRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = pickDeskRecMime();
    const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    deskRec.stream = stream;
    deskRec.mediaRecorder = mr;
    deskRec.mimeType = mr.mimeType || mime || 'audio/webm';
    deskRec.ext = deskRec.mimeType.includes('mp4') ? 'm4a' : deskRec.mimeType.includes('ogg') ? 'ogg' : 'webm';
    deskRec.chunks = [];
    deskRec.elapsedSec = 0;
    deskRec.isRecording = true;
    deskRec.isPaused = false;
    deskRec.micSilent = false;
    deskRec.silentSinceMs = 0;
    deskRec.savedFile = null;
    deskRec.bars = new Array(44).fill(0.06);
    if (deskRec.blobUrl) { URL.revokeObjectURL(deskRec.blobUrl); deskRec.blobUrl = null; }
    deskRec.blob = null;

    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        const ac = new AC();
        const src = ac.createMediaStreamSource(stream);
        const analyser = ac.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        deskRec.audioCtx = ac;
        deskRec.analyser = analyser;
      }
    } catch {}

    mr.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) deskRec.chunks.push(ev.data);
    };
    mr.onstop = () => {
      const blob = new Blob(deskRec.chunks, { type: deskRec.mimeType });
      deskRec.blob = blob;
      if (deskRec.blobUrl) URL.revokeObjectURL(deskRec.blobUrl);
      deskRec.blobUrl = URL.createObjectURL(blob);
      deskRec.isRecording = false;
      deskRec.isPaused = false;
      cleanupDeskRecStream();
      if (state.active?.isRecorder) renderDesktopRecorderPane();
    };
    mr.start(250);
    deskRec.timerId = setInterval(() => {
      if (!deskRec.isPaused) {
        deskRec.elapsedSec += 1;
        const el = document.getElementById('rec-timer');
        if (el) el.textContent = fmtRecClock(deskRec.elapsedSec);
      }
    }, 1000);
    renderDesktopRecorderPane();
  } catch (err) {
    cleanupDeskRecStream();
    toast(`Microphone access failed: ${err.message}`, 'red');
  }
}

async function persistDeskRecording(uploadCloud = false) {
  if (deskRec.savedFile) return deskRec.savedFile;
  if (!deskRec.blob) return null;
  const arr = await deskRec.blob.arrayBuffer();
  const res = await window.air.saveRecordedAudio({
    title: deskRec.title || `Recording_${Date.now()}`,
    ext: deskRec.ext,
    bytes: new Uint8Array(arr),
    uploadCloud,
  });
  if (!res || !res.ok) throw new Error(res?.error || 'Could not save recording');
  deskRec.savedFile = res.file;
  await refreshLibrary();
  return res.file;
}

function renderDesktopRecorderPane() {
  const statusText = deskRec.isPaused
    ? 'Paused'
    : deskRec.isRecording
      ? (deskRec.micSilent ? 'No mic input detected' : 'Recording')
      : deskRec.savedFile
        ? 'Saved to Recordings'
        : deskRec.blob
          ? 'Stopped — ready to save or delete'
          : 'Ready';
  const statusCls = deskRec.isPaused
    ? 'rec-pill paused'
    : deskRec.isRecording
      ? (deskRec.micSilent ? 'rec-pill paused' : 'rec-pill live')
      : deskRec.blob
        ? 'rec-pill saved'
        : 'rec-pill';

  editorPane.innerHTML = `
    <div class="editor-head">
      <button class="btn small" id="rec-back">← Back</button>
      <h1 style="text-align:center;">Record Audio</h1>
      <div style="width:74px;"></div>
    </div>
    <div class="rec-studio">
      <input type="text" class="rec-title-input" id="rec-title-input" value="${escapeHtml(deskRec.title)}" placeholder="Session title" ${deskRec.isRecording ? 'disabled' : ''} />
      <div class="rec-wave-card">
        <div class="${statusCls}"><span class="rec-dot"></span>${escapeHtml(statusText)}</div>
        <div class="rec-timer" id="rec-timer">${fmtRecClock(deskRec.elapsedSec)}</div>
        <canvas id="rec-wave-canvas" class="rec-wave-canvas" aria-label="Live audio waveform"></canvas>
      </div>
      ${deskRec.blob && !deskRec.isRecording ? `
        <div class="rec-after-card">
          <audio controls src="${deskRec.blobUrl}"></audio>
          <div class="rec-after-actions">
            <button class="btn primary" id="rec-transcribe">${ICON.sparkle} Save &amp; Transcribe</button>
            <button class="btn" id="rec-save">${ICON.download} ${deskRec.savedFile ? 'Saved ✓' : 'Save to Library'}</button>
            <button class="btn" id="rec-sync">${ICON.refresh} Save &amp; Cloud Sync</button>
            <button class="btn danger" id="rec-delete">${ICON.trash} Delete</button>
          </div>
        </div>
      ` : ''}
      <div class="rec-controls">
        ${deskRec.isRecording ? `
          <button class="rec-ctrl-secondary" id="rec-pause" title="${deskRec.isPaused ? 'Resume' : 'Pause'}">${deskRec.isPaused ? '▶' : '❚❚'}</button>
          <button class="rec-ctrl-stop" id="rec-stop" title="Stop recording">■</button>
          <div style="width:58px;"></div>
        ` : `
          <button class="btn primary rec-start-btn" id="rec-start">${ICON.mic} ${deskRec.blob ? 'Record Again' : 'Start Recording'}</button>
        `}
      </div>
    </div>
  `;

  document.getElementById('rec-back')?.addEventListener('click', () => {
    if (deskRec.isRecording) {
      if (!confirm('Stop and discard the current recording?')) return;
      try { deskRec.mediaRecorder?.stop(); } catch {}
      cleanupDeskRecStream();
    }
    clearEditor();
    renderFileList();
  });
  document.getElementById('rec-title-input')?.addEventListener('input', (e) => { deskRec.title = e.target.value; });
  document.getElementById('rec-start')?.addEventListener('click', startDesktopRecording);
  document.getElementById('rec-pause')?.addEventListener('click', () => {
    if (!deskRec.mediaRecorder) return;
    if (deskRec.isPaused) { try { deskRec.mediaRecorder.resume(); } catch {} deskRec.isPaused = false; }
    else { try { deskRec.mediaRecorder.pause(); } catch {} deskRec.isPaused = true; }
    renderDesktopRecorderPane();
  });
  document.getElementById('rec-stop')?.addEventListener('click', () => {
    try { deskRec.mediaRecorder?.stop(); } catch {}
  });
  document.getElementById('rec-save')?.addEventListener('click', async () => {
    try {
      const f = await persistDeskRecording(false);
      if (f) toast(`Saved ${f.name} ✓`, 'green');
      renderDesktopRecorderPane();
    } catch (e) { toast(e.message, 'red'); }
  });
  document.getElementById('rec-sync')?.addEventListener('click', async () => {
    try {
      const f = await persistDeskRecording(true);
      if (f) toast(`Saved & syncing ${f.name} ✓`, 'green');
      renderDesktopRecorderPane();
    } catch (e) { toast(e.message, 'red'); }
  });
  document.getElementById('rec-transcribe')?.addEventListener('click', async () => {
    try {
      const f = await persistDeskRecording(true);
      if (!f) return;
      state.view = 'recordings';
      document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.view === 'recordings'));
      await refreshLibrary();
      openAudio(f);
      setTimeout(() => document.getElementById('btn-transcribe')?.click(), 180);
    } catch (e) { toast(e.message, 'red'); }
  });
  document.getElementById('rec-delete')?.addEventListener('click', async () => {
    if (!confirm(`Delete "${deskRec.title || 'recording'}"?`)) return;
    if (deskRec.savedFile) {
      await window.air.deleteFile(deskRec.savedFile.path);
      deskRec.savedFile = null;
      await refreshLibrary();
    }
    if (deskRec.blobUrl) { URL.revokeObjectURL(deskRec.blobUrl); deskRec.blobUrl = null; }
    deskRec.blob = null;
    deskRec.chunks = [];
    deskRec.elapsedSec = 0;
    deskRec.bars = new Array(44).fill(0.08);
    toast('Recording deleted', 'green');
    renderDesktopRecorderPane();
  });

  if (deskRec.rafId) cancelAnimationFrame(deskRec.rafId);
  deskRec.rafId = requestAnimationFrame(drawDeskRecWaveform);
}

function clearEditor() {
  state.stopMic?.();
  stopActiveAudio();
  state.active = null;
  editorPane.innerHTML = `<div class="empty">
    <div class="big">${ICON.mic}</div>
    <div>Select an item on the left, or sync from your phone.<br>
    New files from the phone appear here automatically (like Google Photos).</div>
  </div>`;
}

// ---------- reusable audio player with waveform & speed ----------
function mountAudioPlayer(containerEl, audioPath, { compact = false, onTimeUpdate } = {}) {
  stopActiveAudio();

  containerEl.innerHTML = `
    <div class="audio-player-bar ${compact ? 'compact' : ''}" id="player-bar">
      <div class="player-controls-row">
        <button class="btn play-btn" id="btn-play-pause" aria-label="Play">
          <span id="ic-play">${ICON.play}</span>
          <span id="ic-pause" style="display:none">${ICON.pause}</span>
        </button>
        <button class="btn icon-sm" id="btn-rew" title="Rewind 3s (Ctrl+←)">-3s</button>
        <button class="btn icon-sm" id="btn-fwd" title="Forward 3s (Ctrl+→)">+3s</button>
        <div class="progress-container" id="progress-container">
          <div class="progress-track" id="progress-track">
            <div class="progress-fill" id="progress-fill"></div>
          </div>
          <span class="time-display" id="time-current">0:00</span>
          <span class="time-sep">/</span>
          <span class="time-display" id="time-total">0:00</span>
        </div>
        <select class="speed-select" id="speed-select" title="Playback speed">
          ${[0.75, 1, 1.25, 1.5, 2].map(v => `<option value="${v}" ${Number(state.settings.playbackSpeed || 1) === v ? 'selected' : ''}>${v}x</option>`).join('')}
        </select>
      </div>
      <div class="waveform-wrap" id="waveform-wrap" style="display:none;" title="Click anywhere on waveform to seek">
        <canvas class="waveform-canvas" id="waveform-canvas"></canvas>
      </div>
    </div>`;

  const audio = new Audio(audioPath);
  audio.playbackRate = Number(state.settings.playbackSpeed || 1);
  state.currentAudio = audio;
  let isPlaying = false;
  let waveformPeaks = null;

  const btnPlay = containerEl.querySelector('#btn-play-pause');
  const icPlay = containerEl.querySelector('#ic-play');
  const icPause = containerEl.querySelector('#ic-pause');
  const progressFill = containerEl.querySelector('#progress-fill');
  const progressTrack = containerEl.querySelector('#progress-track');
  const timeCurrent = containerEl.querySelector('#time-current');
  const timeTotal = containerEl.querySelector('#time-total');
  const speedSelect = containerEl.querySelector('#speed-select');
  const waveWrap = containerEl.querySelector('#waveform-wrap');
  const waveCanvas = containerEl.querySelector('#waveform-canvas');

  const setIcon = (playing) => {
    icPlay.style.display = playing ? 'none' : 'flex';
    icPause.style.display = playing ? 'flex' : 'none';
  };

  const togglePlay = () => {
    if (isPlaying) {
      audio.pause();
      isPlaying = false;
      setIcon(false);
    } else {
      audio.play().catch(() => {});
      isPlaying = true;
      setIcon(true);
    }
  };

  const seekTo = (sec, autoplay = false) => {
    if (!audio.duration || !isFinite(audio.duration)) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration, sec));
    if (autoplay && !isPlaying) togglePlay();
  };

  const skip = (delta) => {
    seekTo((audio.currentTime || 0) + delta, false);
  };

  btnPlay.onclick = togglePlay;
  containerEl.querySelector('#btn-rew').onclick = () => skip(-3);
  containerEl.querySelector('#btn-fwd').onclick = () => skip(3);

  speedSelect.onchange = async () => {
    const spd = parseFloat(speedSelect.value) || 1;
    audio.playbackRate = spd;
    state.settings.playbackSpeed = spd;
    window.air.saveSettings({ playbackSpeed: spd }).catch(() => {});
  };

  function drawWaveform(currentSec) {
    if (!waveformPeaks || !waveformPeaks.length || !waveCanvas) return;
    if (waveWrap && waveWrap.style.display === 'none') waveWrap.style.display = 'block';
    const dpr = window.devicePixelRatio || 1;
    const w = waveCanvas.clientWidth * dpr;
    const h = waveCanvas.clientHeight * dpr;
    if (!w || !h) return;
    if (waveCanvas.width !== w || waveCanvas.height !== h) {
      waveCanvas.width = w;
      waveCanvas.height = h;
    }
    const ctx = waveCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    const n = waveformPeaks.length;
    const maxPeak = Math.max(1, ...waveformPeaks);
    const barW = Math.max(1, w / n - 1);
    const step = w / n;
    const progressPct = (audio.duration && isFinite(audio.duration)) ? (currentSec / audio.duration) : 0;

    for (let i = 0; i < n; i++) {
      const norm = waveformPeaks[i] / maxPeak;
      const barH = Math.max(2 * dpr, norm * h * 0.88);
      const x = i * step;
      const played = (i / n) <= progressPct;
      ctx.fillStyle = played ? '#8B5CF6' : 'rgba(139, 92, 246, 0.30)';
      ctx.fillRect(x, (h - barH) / 2, barW, barH);
    }

    if (progressPct > 0) {
      const px = progressPct * w;
      ctx.fillStyle = '#34D399';
      ctx.fillRect(px - 1, 0, 2, h);
    }
  }

  audio.addEventListener('loadedmetadata', () => {
    timeTotal.textContent = fmtT(audio.duration);
    drawWaveform(0);
  });

  audio.addEventListener('timeupdate', () => {
    if (audio.duration && isFinite(audio.duration)) {
      const pct = Math.max(0, Math.min(100, (audio.currentTime / audio.duration) * 100));
      progressFill.style.width = pct + '%';
    }
    timeCurrent.textContent = fmtT(audio.currentTime);
    drawWaveform(audio.currentTime);
    onTimeUpdate?.(audio.currentTime, audio.duration);
  });

  audio.addEventListener('ended', () => {
    isPlaying = false;
    setIcon(false);
  });

  progressTrack.onclick = (e) => {
    if (!audio.duration || !isFinite(audio.duration)) return;
    const rect = progressTrack.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(pct * audio.duration, false);
  };

  waveWrap.onclick = (e) => {
    if (!audio.duration || !isFinite(audio.duration)) return;
    const rect = waveWrap.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(pct * audio.duration, false);
  };

  window.air.getWaveformData(audioPath).then(peaks => {
    if (Array.isArray(peaks) && peaks.length) {
      waveformPeaks = peaks;
      drawWaveform(audio.currentTime || 0);
    }
  }).catch(() => {});

  const api = {
    togglePlay,
    seekTo,
    skip,
    getDuration: () => audio.duration || 0,
  };
  state.playerApi = api;
  return api;
}

// ---------- synced transcript segment builder (fixes timing drift!) ----------
function buildSyncedSegments(rawText, timedSegs, audioDuration) {
  const lines = String(rawText || '')
    .split('\n')
    .filter(l => l.trim() && !l.startsWith('#') && !l.startsWith('<u>'));

  let lastSpeaker = 'വ്യക്തി 1';
  const parsed = lines.map((line, i) => {
    const trimmed = line.trim();
    const boldMatch = /^\*\*(.+?):\*\*\s*(.*)$/.exec(trimmed);
    let speaker = lastSpeaker;
    let text = trimmed;
    if (boldMatch) {
      speaker = boldMatch[1].trim();
      text = boldMatch[2].trim();
      lastSpeaker = speaker;
    }
    return { speaker, text, index: i, time: -1, endTime: -1 };
  });

  if (!parsed.length) return [];

  const validTimed = Array.isArray(timedSegs)
    ? timedSegs.filter(s => s && typeof s.start === 'number' && s.start >= 0)
    : [];

  if (validTimed.length > 0) {
    if (validTimed.length === parsed.length) {
      for (let i = 0; i < parsed.length; i++) {
        parsed[i].time = validTimed[i].start;
        parsed[i].endTime = typeof validTimed[i].end === 'number' ? validTimed[i].end : validTimed[i].start + 4;
      }
    } else {
      // Match edited lines to timed segments by text prefix/overlap, then interpolate gaps
      let searchFrom = 0;
      for (let i = 0; i < parsed.length; i++) {
        const needle = parsed[i].text.slice(0, 24).trim();
        let matchedIdx = -1;
        if (needle.length >= 4) {
          for (let j = searchFrom; j < validTimed.length; j++) {
            const hay = String(validTimed[j].text || '').trim();
            if (hay.includes(needle) || needle.includes(hay.slice(0, 24))) {
              matchedIdx = j;
              break;
            }
          }
        }
        if (matchedIdx >= 0) {
          parsed[i].time = validTimed[matchedIdx].start;
          parsed[i].endTime = typeof validTimed[matchedIdx].end === 'number'
            ? validTimed[matchedIdx].end
            : validTimed[matchedIdx].start + 4;
          searchFrom = matchedIdx + 1;
        }
      }
      // Interpolate any unmatched lines monotonically so binary search never breaks
      const fallbackDur = audioDuration > 0 ? audioDuration : (validTimed[validTimed.length - 1].end || validTimed[validTimed.length - 1].start + 5);
      let lastKnown = 0;
      for (let i = 0; i < parsed.length; i++) {
        if (parsed[i].time >= 0) {
          lastKnown = parsed[i].time;
        } else {
          let nextIdx = -1;
          for (let k = i + 1; k < parsed.length; k++) {
            if (parsed[k].time >= 0) { nextIdx = k; break; }
          }
          const nextTime = nextIdx >= 0 ? parsed[nextIdx].time : fallbackDur;
          const span = (nextIdx >= 0 ? nextIdx : parsed.length) - (i - 1);
          parsed[i].time = lastKnown + (nextTime - lastKnown) / Math.max(1, span);
          lastKnown = parsed[i].time;
        }
      }
    }
    return parsed;
  }

  // Fallback when no _segments.json exists: character-weighted proportional timing
  const weights = parsed.map(p => Math.max(8, p.text.length));
  const totalW = weights.reduce((a, b) => a + b, 0);
  let cum = 0;
  for (let i = 0; i < parsed.length; i++) {
    parsed[i].charStartFrac = cum / totalW;
    cum += weights[i];
    parsed[i].charEndFrac = cum / totalW;
  }
  return parsed;
}

function findActiveLineIndex(segments, currentSec, duration) {
  if (!segments.length) return -1;
  if (segments[0].time >= 0) {
    let lo = 0, hi = segments.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segments[mid].time <= currentSec) lo = mid;
      else hi = mid - 1;
    }
    return segments[lo].time <= currentSec ? lo : 0;
  }
  if (!duration || !isFinite(duration)) return -1;
  const frac = Math.max(0, Math.min(0.9999, currentSec / duration));
  const idx = segments.findIndex(s => frac >= s.charStartFrac && frac < s.charEndFrac);
  return idx >= 0 ? idx : segments.length - 1;
}

// ---------- audio view ----------
async function openAudio(f) {
  state.active = f;
  renderFileList();
  const base = f.name.replace(/\.[^.]+$/, '');
  const all = await window.air.listLocal();
  state.files = all;
  renderFileList();
  const transcriptTwin = findTranscriptTwin(base);

  editorPane.innerHTML = `
    <div class="audio-head">
      <div class="audio-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18.5V22"/></svg></div>
      <div class="audio-info">
        <h1>${escapeHtml(base)}</h1>
        <div class="meta">${fmtSize(f.size)} · ${fmtDate(f.mtime)}</div>
        ${transcriptTwin ? `<div class="transcribed">✓ Transcribed</div>` : `<div class="not-transcribed">Not transcribed yet</div>`}
      </div>
      <div class="audio-head-actions">
        ${transcriptTwin
          ? `<button class="btn primary" id="btn-open-transcript">${ICON.edit} Open in Studio Editor</button>
             <button class="btn tonal" id="btn-retranscribe">${ICON.refresh} Re-transcribe</button>`
          : `<button class="btn primary" id="btn-transcribe">${ICON.sparkle} Transcribe with Gemini</button>
             <button class="btn" id="btn-transcribe-offline">${ICON.cpu} Offline (TinyASR)</button>`}
        <button class="btn" id="btn-reveal">${ICON.folder} Open File Location</button>
        <button class="btn" id="btn-rename">${ICON.edit2} Rename</button>
        <button class="btn danger" id="btn-delete">${ICON.trash} Delete</button>
      </div>
    </div>
    <div id="voice-quality-mount"></div>
    <div id="audio-player-mount"></div>
    ${transcriptTwin ? `<div class="synced-transcript" id="synced-transcript">
      <div class="st-header" style="display:flex;align-items:center;justify-content:space-between;">
        <span id="st-header-label">Transcript — click any line to jump to that moment</span>
        <button class="btn small" id="btn-resync-lines" title="Re-align transcript timestamps with speech pauses in audio">↻ Re-sync</button>
      </div>
      <div class="st-sync-warn" id="st-sync-warn" style="display:none;">
        <span>⚠ Audio sync is disabled because the transcript was edited in Designer / Studio Editor.</span>
      </div>
      <div class="st-lines" id="st-lines"></div>
    </div>` : ''}
    <div class="audio-status" id="audio-status"></div>`;

  const statusEl = document.getElementById('audio-status');
  const stLines = document.getElementById('st-lines');
  const stWarn = document.getElementById('st-sync-warn');
  const stHeadLbl = document.getElementById('st-header-label');
  let syncedSegs = [];
  let lastActiveLine = -1;
  let syncDisabled = false;

  const setSyncDisabled = (disabled) => {
    syncDisabled = !!disabled;
    if (stWarn) stWarn.style.display = syncDisabled ? 'flex' : 'none';
    if (stLines) stLines.classList.toggle('sync-disabled', syncDisabled);
    if (stHeadLbl) {
      stHeadLbl.textContent = syncDisabled
        ? 'Transcript (Sync paused due to edits — click Re-sync to re-align)'
        : 'Transcript — click any line to jump to that moment';
    }
  };

  const player = mountAudioPlayer(document.getElementById('audio-player-mount'), f.path, {
    compact: false,
    onTimeUpdate: (sec, dur) => {
      if (syncDisabled || !syncedSegs.length) return;
      const activeIdx = findActiveLineIndex(syncedSegs, sec, dur);
      if (activeIdx === lastActiveLine || activeIdx < 0) return;
      lastActiveLine = activeIdx;
      stLines?.querySelectorAll('.st-line').forEach((el, i) => {
        el.classList.toggle('active', i === activeIdx);
      });
      const activeEl = stLines?.querySelector('.st-line.active');
      if (activeEl) activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    },
  });

  if (transcriptTwin && stLines) {
    const renderSyncedLines = (rawText, timedSegs) => {
      syncedSegs = buildSyncedSegments(rawText, timedSegs, player.getDuration());
      lastActiveLine = -1;
      stLines.innerHTML = syncedSegs.map((seg, i) =>
        `<div class="st-line" data-line="${i}">
          <span class="st-speaker">${escapeHtml(seg.speaker)}:</span>
          <span class="st-text">${escapeHtml(seg.text)}</span>
        </div>`
      ).join('');
      stLines.querySelectorAll('.st-line').forEach((el, i) => {
        el.onclick = () => {
          if (syncDisabled) return;
          const seg = syncedSegs[i];
          const dur = player.getDuration();
          const target = seg.time >= 0 ? seg.time : (seg.charStartFrac || 0) * dur;
          player.seekTo(target, true);
        };
      });
    };

    Promise.all([
      window.air.readText(transcriptTwin.path),
      window.air.readText(transcriptTwin.path.replace(/\.txt$/i, '_segments.json')).catch(() => null),
      window.air.checkSyncStatus ? window.air.checkSyncStatus(transcriptTwin.path).catch(() => ({ stale: false })) : Promise.resolve({ stale: false }),
    ]).then(async ([res, segRes, syncStatus]) => {
      if (!res.ok || !res.text) return;
      let timedSegs = null;
      if (segRes && segRes.ok && segRes.text) {
        try {
          const parsed = JSON.parse(segRes.text);
          if (Array.isArray(parsed) && parsed.length) timedSegs = parsed;
        } catch {}
      }
      setSyncDisabled(!!(syncStatus && syncStatus.stale));
      renderSyncedLines(res.text, timedSegs);

      // Permanent sync fix: if no _segments.json exists and not edited, align with ffmpeg speech-block detection (~1s)
      if (!timedSegs && !(syncStatus && syncStatus.stale)) {
        const aligned = await window.air.alignTranscript(f.path, transcriptTwin.path);
        if (aligned && aligned.ok && Array.isArray(aligned.segments) && aligned.segments.length) {
          renderSyncedLines(res.text, aligned.segments);
        }
      }
    });

    const btnResync = document.getElementById('btn-resync-lines');
    if (btnResync) btnResync.onclick = async () => {
      btnResync.disabled = true;
      btnResync.textContent = 'Syncing…';
      const [res, aligned] = await Promise.all([
        window.air.readText(transcriptTwin.path),
        window.air.alignTranscript(f.path, transcriptTwin.path),
      ]);
      if (res.ok && aligned && aligned.ok && aligned.segments) {
        setSyncDisabled(false);
        renderSyncedLines(res.text, aligned.segments);
        toast('Audio & text re-synced ✓', 'green');
      } else {
        toast('Re-sync failed', 'red');
      }
      btnResync.disabled = false;
      btnResync.textContent = '↻ Re-sync';
    };
  }

  const btnRe = document.getElementById('btn-retranscribe');
  if (btnRe) btnRe.onclick = async () => {
    if (!confirm(`Re-transcribe "${base}"?\nThe existing transcript will be replaced.`)) return;
    for (const ext of ['.txt', '.docx', '.pdf']) {
      const twin = state.files.find(x => x.dir !== f.dir && x.name === base + ext);
      if (twin) await window.air.deleteFile(twin.path);
    }
    await refreshLibrary();
    toast('Old transcript removed — click Transcribe to regenerate');
    openAudio(f);
  };

  const openTwin = document.getElementById('btn-open-transcript');
  if (openTwin) openTwin.onclick = () => {
    state.view = 'transcripts';
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.view === 'transcripts'));
    openFile(transcriptTwin);
  };

  window.air.onTranscribeProgress((_, d) => {
    if (d.title === base && document.getElementById('audio-status')) {
      document.getElementById('audio-status').textContent = d.status;
    }
  });

  const btnTr = document.getElementById('btn-transcribe');
  if (btnTr) btnTr.onclick = async () => {
    btnTr.disabled = true;
    btnTr.textContent = '⏳ Transcribing…';
    statusEl.textContent = 'Uploading to Gemini…';
    const res = await window.air.transcribeAudio(f.path, base);
    if (res.ok) {
      toast('Transcription complete ✓', 'green');
      await refreshLibrary();
      openAudio(f);
    } else {
      statusEl.innerHTML = `<span style="color:var(--red)">✗ ${escapeHtml(res.error)}</span>`;
      btnTr.disabled = false;
      btnTr.innerHTML = ICON.sparkle + ' Retry Transcribe';
    }
  };

  const btnOff = document.getElementById('btn-transcribe-offline');
  if (btnOff) btnOff.onclick = async () => {
    btnOff.disabled = true;
    btnOff.textContent = '⏳ TinyASR running…';
    statusEl.textContent = 'Running offline TinyASR (~45× realtime)…';
    const res = await window.air.transcribeAudioOffline(f.path, base);
    if (res.ok) {
      toast('Offline transcription complete (TinyASR) ✓', 'green');
      await refreshLibrary();
      openAudio(f);
    } else {
      statusEl.innerHTML = `<span style="color:var(--red)">✗ ${escapeHtml(res.error)}</span>`;
      btnOff.disabled = false;
      btnOff.innerHTML = ICON.cpu + ' Retry Offline (TinyASR)';
    }
  };

  // Async voice quality & distance analysis (Near / Moderate / Far → Offline vs Online recommendation)
  const vqMount = document.getElementById('voice-quality-mount');
  if (vqMount && window.air.analyzeAudioQuality) {
    vqMount.innerHTML = `<div class="vq-card vq-loading"><span class="vq-dot"></span>Analyzing voice clarity &amp; mic distance…</div>`;
    window.air.analyzeAudioQuality(f.path).then((qa) => {
      if (!document.body.contains(vqMount)) return;
      if (!qa || !qa.ok) { vqMount.innerHTML = ''; return; }
      const isOff = qa.recommended === 'offline';
      const distLabel = qa.distance === 'near' ? 'Near · Close-mic' : qa.distance === 'far' ? 'Far · Room mic' : 'Moderate distance';
      vqMount.innerHTML = `
        <div class="vq-card ${isOff ? 'vq-offline' : 'vq-online'}">
          <div class="vq-top">
            <span class="vq-badge">${isOff ? '✓ Offline Recommended (TinyASR)' : '✦ Online Recommended (Gemini)'}</span>
            <span class="vq-metrics">${escapeHtml(distLabel)} · Clarity ${qa.clarityScore}/100 · SNR ${qa.snrDb} dB</span>
          </div>
          <div class="vq-reason">${escapeHtml(qa.reason)}</div>
        </div>`;
      // Visually promote the recommended button while keeping both clickable
      const bOn = document.getElementById('btn-transcribe');
      const bOff = document.getElementById('btn-transcribe-offline');
      if (bOn && bOff) {
        if (isOff) {
          bOff.classList.add('primary');
          bOn.classList.remove('primary');
          bOff.innerHTML = ICON.cpu + ' Offline (TinyASR) · Recommended';
        } else {
          bOn.classList.add('primary');
          bOff.classList.remove('primary');
          bOn.innerHTML = ICON.sparkle + ' Gemini Online · Recommended';
        }
      }
    }).catch(() => { if (document.body.contains(vqMount)) vqMount.innerHTML = ''; });
  }

  document.getElementById('btn-reveal').onclick = () => window.air.revealFile(f.path);
  document.getElementById('btn-rename').onclick = async () => {
    const newName = prompt('Rename recording (and its transcript) to:', base);
    if (!newName || newName === base) return;
    const res = await window.air.renameFile(f.path, newName);
    if (res.ok) {
      toast('Renamed ✓', 'green');
      await refreshLibrary();
      const updated = state.files.find(x => x.path === res.path);
      if (updated) openAudio(updated);
    } else {
      toast('Rename failed: ' + res.error, 'red');
    }
  };
  document.getElementById('btn-delete').onclick = async () => {
    if (!confirm(`Delete "${f.name}"? This also prevents re-downloading from cloud.`)) return;
    await window.air.deleteFile(f.path);
    clearEditor();
    await refreshLibrary();
    toast('Deleted');
  };
}

// ---------- unified transcript studio (replaces separate proofread window!) ----------
async function openFile(f) {
  if (!/\.txt$/i.test(f.name)) {
    const txtTwin = state.files.find(x => x.name === f.name.replace(/\.[^.]+$/, '') + '.txt');
    if (txtTwin) { openFile(txtTwin); return; }
    window.air.revealFile(f.path);
    return;
  }

  const res = await window.air.readText(f.path);
  if (!res.ok) { toast('Could not open file', 'red'); return; }

  const segRes = await window.air.readText(f.path.replace(/\.txt$/i, '_segments.json')).catch(() => null);
  let timedSegs = null;
  if (segRes && segRes.ok && segRes.text) {
    try {
      const parsed = JSON.parse(segRes.text);
      if (Array.isArray(parsed) && parsed.length) timedSegs = parsed;
    } catch {}
  }

  state.active = { ...f, original: res.text, timedSegs };
  renderFileList();
  renderEditor(res.text);

  // Auto-align in background if no _segments.json exists yet
  if (!timedSegs) {
    const base = f.name.replace(/\.txt$/i, '');
    const audioTwin = findAudioTwin(base);
    if (audioTwin) {
      window.air.alignTranscript(audioTwin.path, f.path).then(aligned => {
        if (aligned && aligned.ok && Array.isArray(aligned.segments) && state.active?.path === f.path) {
          state.active.timedSegs = aligned.segments;
        }
      }).catch(() => {});
    }
  }
}

function renderEditor(text) {
  state.stopMic?.();
  stopActiveAudio();
  const base = state.active.name.replace(/\.txt$/i, '');
  const audioTwin = findAudioTwin(base);
  const initLang = getActiveLang();
  const kbLbl = initLang.kbLabel || 'Translit';
  const modKey = /Mac/i.test(navigator.platform) ? '⌘' : 'Ctrl';
  const altKey = /Mac/i.test(navigator.platform) ? '⌥' : 'Alt';
  let activeSegIdx = -1;

  editorPane.innerHTML = `
    <div class="editor-head">
      <h1 title="${escapeHtml(base)}">${escapeHtml(base)}</h1>
      <button class="btn small" id="btn-mode" title="Switch between full-text editor and timestamped segments">${state.editorMode === 'segments' ? `${ICON.doc} Text Mode` : `${ICON.clock} Segments`}</button>
      <button class="btn small" id="btn-manglish" style="${initLang.itc ? '' : 'display:none;'}" title="Type English letters, get ${escapeHtml(initLang.name)} words (${modKey}M)">${ICON.edit} ${escapeHtml(kbLbl)}: ${initLang.itc ? 'ON' : 'OFF'}</button>
      <button class="btn small" id="btn-mic" title="Voice dictate ${escapeHtml(initLang.name)} into editor (${altKey}M)">${ICON.mic} Mic</button>
      <button class="btn small" id="btn-find" title="Find & Replace (${modKey}F)">${ICON.search} Find</button>
      ${text.includes('\uFFFD') ? `<button class="btn small" id="btn-next-corrupt" style="border-color:var(--red);color:var(--red);" title="Jump to next corrupted character">Fix</button>` : ''}
      <div class="more-wrap">
        <button class="btn small" id="btn-more" title="Additional tools">${ICON.more} More</button>
        <div class="more-menu" id="more-menu" style="display:none;">
          <div class="more-label">AI &amp; Document</div>
          <button class="more-item" id="m-ocr-append" title="Scan &amp; Insert Book Page (OCR)"><span class="mi-ic">${ICON.scan}</span><span>Scan &amp; Insert Page (OCR)</span></button>
          <button class="more-item" id="m-fix-spelling"><span class="mi-ic">${ICON.sparkle}</span><span>Fix Spelling &amp; Punctuation</span></button>
          <button class="more-item" id="m-book-narrative"><span class="mi-ic">${ICON.book}</span><span>Format as Book Narrative</span></button>
          <button class="more-item" id="m-export-dtp" title="Export for Kerala DTP (ML-TT / A5)"><span class="mi-ic">${ICON.printer}</span><span>Export for DTP (A5)</span></button>
          <div class="more-sep"></div>
          <div class="more-label">History</div>
          <button class="more-item" id="m-snapshots"><span class="mi-ic">${ICON.history}</span><span>Previous Versions</span></button>
          <button class="more-item" id="m-revert-original"><span class="mi-ic">${ICON.rotateCcw}</span><span>Revert to Original</span></button>
          <button class="more-item" id="m-undo"><span class="mi-ic">${ICON.undo}</span><span>Undo Session Changes</span></button>
          <div class="more-sep"></div>
          <button class="more-item" id="m-rename"><span class="mi-ic">${ICON.edit2}</span><span>Rename Transcript</span></button>
          <button class="more-item danger" id="m-delete"><span class="mi-ic">${ICON.trash}</span><span>Delete Transcript</span></button>
        </div>
      </div>
      <button class="btn small ai-rewrite-btn" id="btn-ai-assist" title="AI Rewrite: rewrite selected lines into first-person book narrative">${ICON.sparkle} AI Rewrite</button>
      <button class="btn small" id="btn-book-view" title="Visual 3D Book Preview & Self-DTP Layout">${ICON.book} Book</button>
      <button class="btn small primary" id="btn-export">${ICON.download} Export</button>
    </div>
    <div id="editor-player-mount"></div>
    <div class="manglish-bar" id="manglish-bar" style="display:none;"></div>
    <div class="dictation-bar" id="dictation-bar" style="display:none;">
      <span class="mic-dot"></span>
      <span id="dictation-status" style="font-weight:600;">Listening… speak in ${escapeHtml(initLang.name)}</span>
      <div class="mic-meter"><div class="mic-meter-fill" id="mic-meter-fill"></div></div>
      <span id="dictation-timer" style="font-size:12px;color:var(--text-secondary);font-variant-numeric:tabular-nums;">0:00</span>
      <button class="btn small primary" id="btn-mic-stop">✓ Insert (Alt+M)</button>
      <button class="btn small" id="btn-mic-cancel">✕ Cancel</button>
    </div>
    <div class="find-bar" id="find-bar" style="display:none;">
      <input type="text" id="find-input" placeholder="Find…">
      <input type="text" id="replace-input" placeholder="Replace with…">
      <button class="btn small" id="btn-replace-one">Replace</button>
      <button class="btn small primary" id="btn-replace-all">Replace All</button>
      <button class="btn small" id="btn-find-close">✕</button>
    </div>
    <div class="editor-workspace">
      <div class="editor-main">
        <textarea class="editor-text" id="editor" spellcheck="false" lang="${escapeHtml(initLang.code)}" style="display:${state.editorMode === 'text' ? 'block' : 'none'}"></textarea>
        <div class="segment-editor-list" id="segment-editor-list" style="display:${state.editorMode === 'segments' ? 'flex' : 'none'}"></div>
      </div>
    </div>
    <div class="status-bar">
      <span id="stat-words"></span>
      <span id="stat-save" class="saved"></span>
      <span class="font-ctl" title="Adjust reading font size">
        <button id="btn-font-dec">A-</button>
        <button id="btn-font-inc">A+</button>
      </span>
      <span id="editor-shortcuts-hint" style="margin-left:auto">${modKey}+Space play/pause · ${modKey}+←/→ seek${initLang.itc ? ` · ${modKey}+M ${escapeHtml(kbLbl)}` : ''} · ${altKey}+M Mic · ${modKey}+S export</span>
    </div>`;

  const ta = document.getElementById('editor');
  const segListEl = document.getElementById('segment-editor-list');
  ta.value = text;
  const applyFontSize = (sz) => {
    const clamped = Math.max(14, Math.min(28, Number(sz) || 17));
    ta.style.fontSize = clamped + 'px';
    state.settings.editorFontSize = clamped;
    return clamped;
  };
  applyFontSize(state.settings.editorFontSize || 17);
  document.getElementById('btn-font-dec').onclick = () => {
    const next = applyFontSize((state.settings.editorFontSize || 17) - 2);
    window.air.saveSettings({ editorFontSize: next }).catch(() => {});
  };
  document.getElementById('btn-font-inc').onclick = () => {
    const next = applyFontSize((state.settings.editorFontSize || 17) + 2);
    window.air.saveSettings({ editorFontSize: next }).catch(() => {});
  };
  // Save a safety snapshot on open
  window.air.saveSnapshot(state.active.path, text).catch(() => {});
  updateStats();

  // Mount compact audio player if matching audio exists
  let player = null;
  if (audioTwin) {
    player = mountAudioPlayer(document.getElementById('editor-player-mount'), audioTwin.path, {
      compact: true,
      onTimeUpdate: (sec, dur) => {
        if (state.editorMode !== 'segments' || !state.segments.length) return;
        const idx = findActiveLineIndex(state.segments, sec, dur);
        if (idx === activeSegIdx || idx < 0) return;
        activeSegIdx = idx;
        segListEl.querySelectorAll('.seg-card').forEach((el, i) => el.classList.toggle('active', i === idx));
        const activeCard = segListEl.querySelector('.seg-card.active');
        if (activeCard) activeCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      },
    });
  }

  function renderSegmentCards() {
    const dur = player ? player.getDuration() : 0;
    state.segments = buildSyncedSegments(ta.value, state.active.timedSegs, dur);
    segListEl.innerHTML = '';
    if (!state.segments.length) {
      segListEl.innerHTML = '<div style="padding:24px;color:var(--text-secondary);text-align:center;">No dialogue lines yet. Switch to Text Mode to write.</div>';
      return;
    }
    state.segments.forEach((seg, i) => {
      const card = document.createElement('div');
      card.className = 'seg-card' + (i === activeSegIdx ? ' active' : '');
      const tSec = seg.time >= 0 ? seg.time : (seg.charStartFrac || 0) * (dur || 0);
      const confBadge = seg.confidence
        ? `<span class="conf-badge ${seg.confidence}">${seg.confidence}</span>`
        : '';
      card.innerHTML = `
        <div class="seg-card-head">
          <span class="seg-speaker">${escapeHtml(seg.speaker)}</span>
          <span style="display:flex;gap:6px;align-items:center;">
            ${confBadge}
            ${audioTwin ? `<button class="seg-time-btn" title="Play from here">▶ ${fmtT(tSec)}</button>` : ''}
          </span>
        </div>
        <div class="seg-text-edit" contenteditable="true" lang="${escapeHtml(getActiveLang().code)}">${escapeHtml(seg.text)}</div>
        ${(seg.live_draft_text || seg.flag_reason) ? `
          <div class="diff-box">
            ${seg.flag_reason ? `<div class="diff-lbl">⚠ ${escapeHtml(seg.flag_reason)}</div>` : ''}
            ${seg.live_draft_text ? `<div class="diff-row"><div class="diff-lbl">Original Draft:</div><div class="diff-val">${escapeHtml(seg.live_draft_text)}</div><button class="btn small use-orig-btn">Revert to Original</button></div>` : ''}
          </div>` : ''}`;

      const timeBtn = card.querySelector('.seg-time-btn');
      if (timeBtn && player) {
        timeBtn.onclick = () => {
          const d = player.getDuration();
          const target = seg.time >= 0 ? seg.time : (seg.charStartFrac || 0) * d;
          player.seekTo(target, true);
        };
      }
      const editDiv = card.querySelector('.seg-text-edit');
      editDiv.addEventListener('blur', () => {
        const newText = editDiv.textContent.trim();
        if (newText !== seg.text) {
          seg.text = newText;
          syncSegmentsBackToText();
        }
      });
      const revertBtn = card.querySelector('.use-orig-btn');
      if (revertBtn) {
        revertBtn.onclick = () => {
          seg.text = seg.live_draft_text;
          editDiv.textContent = seg.text;
          syncSegmentsBackToText();
        };
      }
      segListEl.appendChild(card);
    });
  }

  function syncSegmentsBackToText() {
    // Preserve any # heading or <u> subtitle at the top of ta.value
    const headerLines = ta.value.split('\n').filter(l => l.trim().startsWith('#') || l.trim().startsWith('<u>'));
    const body = state.segments.map(s => `**${s.speaker}:** ${s.text}`).join('\n\n');
    ta.value = (headerLines.length ? headerLines.join('\n') + '\n\n' : '') + body;
    scheduleSave();
  }

  if (state.editorMode === 'segments') renderSegmentCards();

  document.getElementById('btn-mode').onclick = () => {
    state.editorMode = state.editorMode === 'text' ? 'segments' : 'text';
    document.getElementById('btn-mode').innerHTML = state.editorMode === 'segments' ? `${ICON.doc} Text Mode` : `${ICON.clock} Segments`;
    ta.style.display = state.editorMode === 'text' ? 'block' : 'none';
    segListEl.style.display = state.editorMode === 'segments' ? 'flex' : 'none';
    if (state.editorMode === 'segments') renderSegmentCards();
  };

  // ---- Smart Phonetic Transliteration + Candidate Bar (adapts to selected Region & Language) ----
  let manglishOn = Boolean(initLang.itc);
  let activeLatinWord = '';
  let activeCandidates = [];
  let suggestTimer = null;
  let lastSegEditDiv = null;
  const btnManglish = document.getElementById('btn-manglish');
  const manglishBar = document.getElementById('manglish-bar');
  const shortcutsHint = document.getElementById('editor-shortcuts-hint');

  const hideManglishBar = () => {
    activeLatinWord = '';
    activeCandidates = [];
    if (manglishBar) manglishBar.style.display = 'none';
  };

  const setManglish = (on) => {
    const lang = getActiveLang();
    const label = lang.kbLabel || 'Translit';
    if (!lang.itc) {
      manglishOn = false;
      btnManglish.style.display = 'none';
      hideManglishBar();
      return;
    }
    manglishOn = Boolean(on);
    btnManglish.style.display = '';
    btnManglish.title = `Type English letters, get ${lang.name} words (${modKey}M)`;
    btnManglish.innerHTML = `${ICON.edit} ${escapeHtml(label)}: ${manglishOn ? 'ON' : 'OFF'}`;
    btnManglish.style.borderColor = manglishOn ? 'var(--accent)' : '';
    btnManglish.style.color = manglishOn ? 'var(--accent)' : '';
    if (!manglishOn) hideManglishBar();
  };
  setManglish(Boolean(initLang.itc));
  btnManglish.onclick = () => setManglish(!manglishOn);

  state.onLanguageChanged = (nextLang) => {
    if (!document.getElementById('btn-manglish')) return;
    ta.setAttribute('lang', nextLang.code);
    const micBtnEl = document.getElementById('btn-mic');
    if (micBtnEl) micBtnEl.title = `Voice dictate ${nextLang.name} into editor (${altKey}M)`;
    const ds = document.getElementById('dictation-status');
    if (ds) ds.textContent = `Listening… speak in ${nextLang.name}`;
    if (shortcutsHint) {
      shortcutsHint.textContent = `${modKey}+Space play/pause · ${modKey}+←/→ seek${nextLang.itc ? ` · ${modKey}+M ${nextLang.kbLabel}` : ''} · ${altKey}+M Mic · ${modKey}+S export`;
    }
    hideManglishBar();
    setManglish(Boolean(nextLang.itc));
  };

  function renderManglishBar() {
    if (!manglishOn || !activeLatinWord || !activeCandidates.length) {
      if (manglishBar) manglishBar.style.display = 'none';
      return;
    }
    manglishBar.style.display = 'flex';
    manglishBar.innerHTML = `
      <span class="ml-typing">${escapeHtml(activeLatinWord)}</span>
      ${activeCandidates.map((c, idx) => `
        <button class="ml-chip ${idx === 0 ? 'first' : ''}" data-idx="${idx}" title="Press ${idx + 1} or click">
          <span class="num">${idx + 1}</span>
          <span>${escapeHtml(c)}</span>
        </button>`).join('')}
      <span style="margin-left:auto;font-size:11px;color:var(--text-secondary);">Space = pick #1 · 1-${activeCandidates.length} = pick · Esc = keep</span>`;
    manglishBar.querySelectorAll('.ml-chip').forEach(btn => {
      btn.onmousedown = (ev) => {
        ev.preventDefault(); // keep focus in textarea
        commitManglishCandidate(parseInt(btn.dataset.idx, 10), ' ');
      };
    });
  }

  function commitManglishCandidate(idx, boundaryChar = '') {
    const choice = activeCandidates[idx];
    if (!choice) return false;
    const pos = ta.selectionStart;
    const before = ta.value.slice(0, pos);
    const m = before.match(/([A-Za-z]+)$/);
    if (!m) { hideManglishBar(); return false; }
    const after = ta.value.slice(pos);
    const prefix = before.slice(0, before.length - m[1].length);
    ta.value = prefix + choice + boundaryChar + after;
    const newPos = (prefix + choice + boundaryChar).length;
    ta.setSelectionRange(newPos, newPos);
    hideManglishBar();
    scheduleSave();
    return true;
  }

  function refreshManglishSuggestions() {
    const lang = getActiveLang();
    if (!manglishOn || !lang.itc) { hideManglishBar(); return; }
    const pos = ta.selectionStart;
    const before = ta.value.slice(0, pos);
    const m = before.match(/([A-Za-z]+)$/);
    if (!m) { hideManglishBar(); return; }
    const word = m[1];
    activeLatinWord = word;
    const cacheKey = `${lang.itc}|${word.toLowerCase()}`;
    const cached = translitCache.get(cacheKey);
    const local = (lang.code === 'ml' && window.Manglish) ? window.Manglish.getCandidates(word) : [];
    activeCandidates = cached || local;
    renderManglishBar();

    if (cached) return;
    clearTimeout(suggestTimer);
    suggestTimer = setTimeout(async () => {
      const merged = await fetchTranslitCandidates(word, lang);
      if (merged.length && activeLatinWord === word && getActiveLang().code === lang.code) {
        activeCandidates = merged;
        renderManglishBar();
      }
    }, 55);
  }

  ta.addEventListener('keydown', (e) => {
    const lang = getActiveLang();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
      if (!lang.itc) return;
      e.preventDefault();
      setManglish(!manglishOn);
      return;
    }
    if (!manglishOn || !lang.itc) return;

    if (e.key === 'Escape' && activeCandidates.length) {
      e.preventDefault();
      hideManglishBar();
      return;
    }

    // Number keys 1-6 pick candidate when typing a Latin word
    if (activeCandidates.length && /^[1-6]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const idx = parseInt(e.key, 10) - 1;
      if (idx < activeCandidates.length) {
        e.preventDefault();
        commitManglishCandidate(idx, ' ');
        return;
      }
    }

    if (e.key !== ' ' && e.key !== 'Enter' && !(/^[.,;:!?]$/.test(e.key))) return;

    const pos = ta.selectionStart;
    const before = ta.value.slice(0, pos);
    const wm = before.match(/([A-Za-z]+)$/);
    if (!wm) return;

    const typedWord = wm[1];
    const boundaryChar = e.key === 'Enter' ? '\n' : e.key;
    if (activeCandidates.length && activeLatinWord.toLowerCase() === typedWord.toLowerCase()) {
      e.preventDefault();
      commitManglishCandidate(0, boundaryChar);
      return;
    }
    // Check cache first for instant conversion
    const cached = translitCache.get(`${lang.itc}|${typedWord.toLowerCase()}`);
    if (cached && cached.length) {
      e.preventDefault();
      activeLatinWord = typedWord;
      activeCandidates = cached;
      commitManglishCandidate(0, boundaryChar);
      return;
    }
    // Local fallback ONLY for Malayalam
    if (lang.code === 'ml' && window.Manglish) {
      const res = window.Manglish.transliterateLastWord(before);
      if (res) {
        e.preventDefault();
        const after = ta.value.slice(pos);
        ta.value = res.before + res.malayalam + boundaryChar + after;
        const newPos = (res.before + res.malayalam + boundaryChar).length;
        ta.setSelectionRange(newPos, newPos);
        hideManglishBar();
        scheduleSave();
        return;
      }
    }
    // For all other transliteration languages (Hindi, Telugu, Kannada, Tamil, Chinese, etc.), fetch async before committing
    e.preventDefault();
    const after = ta.value.slice(pos);
    const prefix = before.slice(0, before.length - typedWord.length);
    ta.value = prefix + typedWord + boundaryChar + after;
    const insertedPos = (prefix + typedWord + boundaryChar).length;
    ta.setSelectionRange(insertedPos, insertedPos);
    hideManglishBar();
    scheduleSave();
    fetchTranslitCandidates(typedWord, lang).then((cands) => {
      if (!cands.length || getActiveLang().code !== lang.code) return;
      const curPos = ta.selectionStart;
      const targetStr = typedWord + boundaryChar;
      const startIdx = insertedPos - targetStr.length;
      if (ta.value.slice(startIdx, insertedPos) === targetStr) {
        const replacement = cands[0] + boundaryChar;
        ta.value = ta.value.slice(0, startIdx) + replacement + ta.value.slice(insertedPos);
        const delta = replacement.length - targetStr.length;
        if (curPos >= insertedPos) ta.setSelectionRange(curPos + delta, curPos + delta);
        scheduleSave();
      }
    });
  });

  function scheduleSave() {
    state.dirty = true;
    updateStats();
    document.getElementById('stat-save').textContent = 'Saving…';
    if (!IS_EDITOR_DECK && state.dualBookMode && state.active) {
      clearTimeout(state.liveBookTimer);
      state.liveBookTimer = setTimeout(() => {
        window.air.dualSend({ type: 'book-live-text', path: state.active.path, text: ta.value });
      }, 180);
    }
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(saveNow, 800);
  }

  ta.addEventListener('input', () => {
    scheduleSave();
    refreshManglishSuggestions();
  });
  ta.addEventListener('click', refreshManglishSuggestions);

  // Track last focused segment card for voice dictation insertion
  segListEl.addEventListener('focusin', (e) => {
    if (e.target.classList?.contains('seg-text-edit')) lastSegEditDiv = e.target;
  });

  // ---- Voice Dictation (Mic — Gboard-style Malayalam + Manglish) ----
  const btnMic = document.getElementById('btn-mic');
  const dictBar = document.getElementById('dictation-bar');
  const dictStatus = document.getElementById('dictation-status');
  const dictTimerEl = document.getElementById('dictation-timer');
  const meterFill = document.getElementById('mic-meter-fill');
  let micState = { active: false, recorder: null, stream: null, chunks: [], timerId: null, rafId: null, audioCtx: null, startedAt: 0 };

  function insertTextAtEditorCursor(spokenText) {
    const clean = String(spokenText || '').trim();
    if (!clean) return;
    if (state.editorMode === 'segments' && lastSegEditDiv) {
      const cur = lastSegEditDiv.textContent;
      const sep = cur && !/\s$/.test(cur) ? ' ' : '';
      lastSegEditDiv.textContent = cur + sep + clean;
      lastSegEditDiv.dispatchEvent(new Event('blur'));
      return;
    }
    if (state.editorMode === 'segments') {
      // Switch to text mode or append to end
      const cur = ta.value;
      const sep = cur && !/\s$/.test(cur) ? ' ' : '';
      ta.value = cur + sep + clean;
      renderSegmentCards();
      scheduleSave();
      return;
    }
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    const before = ta.value.slice(0, start);
    const after = ta.value.slice(end);
    const lead = before && !/[\s\n]$/.test(before) ? ' ' : '';
    const trail = after && !/^[\s\n.,!?]/.test(after) ? ' ' : '';
    ta.value = before + lead + clean + trail + after;
    const newPos = (before + lead + clean + trail).length;
    ta.focus();
    ta.setSelectionRange(newPos, newPos);
    scheduleSave();
  }

  function cleanupMic() {
    clearInterval(micState.timerId);
    cancelAnimationFrame(micState.rafId);
    if (micState.stream) {
      micState.stream.getTracks().forEach(t => { try { t.stop(); } catch {} });
    }
    if (micState.audioCtx) {
      try { micState.audioCtx.close(); } catch {}
    }
    micState = { active: false, recorder: null, stream: null, chunks: [], timerId: null, rafId: null, audioCtx: null, startedAt: 0 };
    btnMic.classList.remove('recording');
    btnMic.innerHTML = `${ICON.mic} Mic`;
    dictBar.style.display = 'none';
    meterFill.style.width = '0%';
  }

  async function startDictation() {
    if (micState.active) return;
    // Pause audio playback so mic doesn't record speaker output
    if (state.currentAudio && !state.currentAudio.paused && state.playerApi) {
      state.playerApi.togglePlay();
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '');
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      micState.active = true;
      micState.stream = stream;
      micState.recorder = recorder;
      micState.chunks = [];
      micState.startedAt = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) micState.chunks.push(ev.data);
      };

      // Live volume meter
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      micState.audioCtx = audioCtx;
      const dataArr = new Uint8Array(analyser.frequencyBinCount);
      const tickMeter = () => {
        if (!micState.active) return;
        analyser.getByteFrequencyData(dataArr);
        let sum = 0;
        for (let i = 0; i < dataArr.length; i++) sum += dataArr[i];
        const avg = sum / dataArr.length;
        meterFill.style.width = Math.min(100, Math.round((avg / 90) * 100)) + '%';
        micState.rafId = requestAnimationFrame(tickMeter);
      };
      tickMeter();

      micState.timerId = setInterval(() => {
        dictTimerEl.textContent = fmtT((Date.now() - micState.startedAt) / 1000);
      }, 250);

      btnMic.classList.add('recording');
      btnMic.innerHTML = `${ICON.mic} Listening…`;
      dictStatus.textContent = `Listening… speak in ${getActiveLang().name}`;
      dictTimerEl.textContent = '0:00';
      dictBar.style.display = 'flex';
      recorder.start(250);
    } catch (err) {
      cleanupMic();
      toast('Microphone access denied or unavailable: ' + (err.message || err), 'red');
    }
  }

  async function stopDictation(cancel = false) {
    if (!micState.active || !micState.recorder) return;
    const rec = micState.recorder;
    if (cancel) {
      rec.onstop = () => cleanupMic();
      rec.stop();
      return;
    }
    dictStatus.textContent = 'Transcribing speech…';
    const blob = await new Promise((resolve) => {
      rec.onstop = () => resolve(new Blob(micState.chunks, { type: rec.mimeType || 'audio/webm' }));
      rec.stop();
    });
    cleanupMic();
    if (!blob || blob.size < 500) {
      toast('No speech captured');
      return;
    }
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    const audioBase64 = btoa(binary);
    const pos = ta.selectionStart ?? ta.value.length;
    const contextTail = ta.value.slice(Math.max(0, pos - 160), pos);
    toast(`Converting voice to ${getActiveLang().name}…`);
    const res = await window.air.dictateAudio({
      audioBase64,
      mimeType: (blob.type || 'audio/webm').split(';')[0],
      glossaryTerms: state.glossary,
      contextTail,
    });
    if (res.ok && res.text) {
      insertTextAtEditorCursor(res.text);
      toast('Voice text inserted ✓', 'green');
    } else if (res.ok && !res.text) {
      toast('No speech recognized');
    } else {
      toast('Voice dictation failed: ' + (res.error || 'unknown error'), 'red');
    }
  }

  state.toggleMic = () => (micState.active ? stopDictation(false) : startDictation());
  state.stopMic = () => { if (micState.active) stopDictation(true); };
  btnMic.onclick = () => state.toggleMic();
  document.getElementById('btn-mic-stop').onclick = () => stopDictation(false);
  document.getElementById('btn-mic-cancel').onclick = () => stopDictation(true);

  // ---- Find & Replace ----
  const findBar = document.getElementById('find-bar');
  const toggleFind = (show) => {
    findBar.style.display = show ? 'flex' : 'none';
    if (show) document.getElementById('find-input').focus();
  };
  document.getElementById('btn-find').onclick = () => toggleFind(findBar.style.display === 'none');
  const btnCorrupt = document.getElementById('btn-next-corrupt');
  if (btnCorrupt) {
    btnCorrupt.onclick = () => {
      const cur = ta.selectionEnd || 0;
      let idx = ta.value.indexOf('\uFFFD', cur);
      if (idx < 0) idx = ta.value.indexOf('\uFFFD');
      if (idx < 0) {
        btnCorrupt.remove();
        return toast('All  characters fixed ✓', 'green');
      }
      // Select contiguous  characters so user can type or use Mic/Manglish to replace
      let end = idx;
      while (end < ta.value.length && ta.value[end] === '\uFFFD') end++;
      ta.focus();
      ta.setSelectionRange(idx, end);
      // Scroll textarea to selection
      const linesBefore = ta.value.slice(0, idx).split('\n').length;
      ta.scrollTop = Math.max(0, (linesBefore - 4) * 32);
    };
  }
  document.getElementById('btn-find-close').onclick = () => toggleFind(false);
  document.getElementById('btn-replace-one').onclick = () => {
    const q = document.getElementById('find-input').value;
    const rep = document.getElementById('replace-input').value;
    if (!q || !ta.value.includes(q)) return toast('Not found');
    ta.value = ta.value.replace(q, rep);
    if (state.editorMode === 'segments') renderSegmentCards();
    scheduleSave();
  };
  document.getElementById('btn-replace-all').onclick = () => {
    const q = document.getElementById('find-input').value;
    const rep = document.getElementById('replace-input').value;
    if (!q || !ta.value.includes(q)) return toast('Not found');
    const count = ta.value.split(q).length - 1;
    ta.value = ta.value.split(q).join(rep);
    if (state.editorMode === 'segments') renderSegmentCards();
    scheduleSave();
    toast(`Replaced ${count} occurrence(s)`, 'green');
  };

  // ---- Clean "⋯ More" menu ----
  const btnMore = document.getElementById('btn-more');
  const moreMenu = document.getElementById('more-menu');
  const closeMore = () => { if (moreMenu) moreMenu.style.display = 'none'; };
  btnMore.onclick = (e) => {
    e.stopPropagation();
    moreMenu.style.display = moreMenu.style.display === 'none' ? 'flex' : 'none';
  };
  document.addEventListener('click', closeMore, { once: false });

  document.getElementById('m-revert-original').onclick = async () => {
    closeMore();
    const res = await window.air.getOriginalSnapshot(state.active.path);
    const origText = (res?.ok && typeof res.text === 'string') ? res.text : state.active.original;
    if (origText === ta.value) return toast('Already showing the original transcription');
    if (!confirm('Revert to the original first transcription?\nAll changes made since then will be replaced (a safety backup will be saved in Restore Previous Version first).')) return;
    await window.air.saveSnapshot(state.active.path, ta.value);
    ta.value = origText;
    if (state.editorMode === 'segments') renderSegmentCards();
    await saveNow(true);
    toast('Reverted to original transcription ✓', 'green');
  };
  document.getElementById('m-undo').onclick = async () => {
    closeMore();
    await window.air.saveSnapshot(state.active.path, ta.value);
    ta.value = state.active.original;
    if (state.editorMode === 'segments') renderSegmentCards();
    saveNow(true);
  };
  document.getElementById('m-rename').onclick = async () => {
    closeMore();
    const newName = prompt('Rename transcript to:', base);
    if (!newName || !newName.trim() || newName.trim() === base) return;
    const res = await window.air.renameFile(state.active.path, newName.trim());
    if (!res || !res.ok) return toast(res?.error || 'Rename failed', 'red');
    await refreshLibrary();
    const updated = state.files.find(x => x.path === res.path);
    if (updated) openFile(updated);
    toast('Renamed ✓', 'green');
  };
  document.getElementById('m-delete').onclick = async () => {
    closeMore();
    if (!confirm(`Delete "${base}"?\nThis removes the transcript and any exported DOCX/PDF.`)) return;
    clearTimeout(state.saveTimer);
    await window.air.deleteFile(state.active.path);
    clearEditor();
    await refreshLibrary();
    toast('Deleted');
  };
  document.getElementById('m-ocr-append').onclick = async () => {
    closeMore();
    toast('Select book photo(s) or PDF to scan…');
    window.air.onOcrProgress((_, d) => {
      if (d?.status) cloudBadge.innerHTML = `<span style="color:var(--accent)">${escapeHtml(d.status)}</span>`;
    });
    const res = await window.air.ocrAppend();
    if (res.ok && res.text) {
      await window.air.saveSnapshot(state.active.path, ta.value);
      insertTextAtEditorCursor('\n\n' + res.text);
      toast('Scanned book page inserted ✓', 'green');
    } else if (res.error) {
      toast('OCR failed: ' + res.error, 'red');
    }
  };

  const runBookClean = async (mode) => {
    closeMore();
    if (!confirm(mode === 'narrative'
      ? 'Format this text as smooth book narrative paragraphs?\n(A backup snapshot will be saved automatically.)'
      : `Fix ${getActiveLang().name} spelling and punctuation?\n(A backup snapshot will be saved automatically.)`)) return;
    await window.air.saveSnapshot(state.active.path, ta.value);
    toast(mode === 'narrative' ? 'Formatting for book…' : 'Fixing spelling & punctuation…');
    const res = await window.air.cleanTranscript({ text: ta.value, mode });
    if (res.ok && res.text) {
      ta.value = res.text;
      if (state.editorMode === 'segments') renderSegmentCards();
      await saveNow();
      toast('Updated ✓ (Previous version saved in Restore)', 'green');
    } else {
      toast('Cleanup failed: ' + (res.error || 'unknown error'), 'red');
    }
  };
  document.getElementById('m-fix-spelling').onclick = () => runBookClean('spelling');
  document.getElementById('m-book-narrative').onclick = () => runBookClean('narrative');

  document.getElementById('m-snapshots').onclick = async () => {
    closeMore();
    const snaps = await window.air.listSnapshots(state.active.path);
    if (!snaps.length) return toast('No previous versions saved yet');
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card" style="width:480px;">
        <h2>Restore Previous Version</h2>
        <div style="max-height:300px;overflow-y:auto;">
          ${snaps.map((s, idx) => `
            <div class="snap-item" data-path="${escapeHtml(s.path)}">
              <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:700;margin-bottom:4px;">
                <span>${idx === 0 ? 'Latest backup' : `Version ${snaps.length - idx}`} · ${fmtDate(s.mtime)}</span>
                <span>${s.words} words</span>
              </div>
              <div style="font-size:11.5px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(s.preview)}</div>
            </div>`).join('')}
        </div>
        <div class="modal-actions"><button class="btn" id="snap-close">Close</button></div>
      </div>`;
    document.body.appendChild(backdrop);
    backdrop.querySelector('#snap-close').onclick = () => backdrop.remove();
    backdrop.onclick = (e) => { if (e.target === backdrop) backdrop.remove(); };
    backdrop.querySelectorAll('.snap-item').forEach(el => {
      el.onclick = async () => {
        const res = await window.air.restoreSnapshot(el.dataset.path);
        if (res.ok) {
          ta.value = res.text;
          if (state.editorMode === 'segments') renderSegmentCards();
          await saveNow();
          toast('Restored previous version ✓', 'green');
        }
        backdrop.remove();
      };
    });
  };

  document.getElementById('m-export-dtp').onclick = () => {
    closeMore();
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card">
        <h2>Export for Kerala DTP Center</h2>
        <div class="modal-field">
          <label>Font / File Format</label>
          <select id="dtp-fmt">
            <option value="mltt">ML-TTKarthika Legacy RTF (PageMaker / CorelDraw)</option>
            <option value="unicode">Unicode DOCX (MS Word / Modern InDesign)</option>
          </select>
        </div>
        <div class="modal-field">
          <label>Book PDF Page Size</label>
          <select id="dtp-size">
            <option value="A5">A5 Book Size (148 × 210 mm)</option>
            <option value="A4">A4 Standard (210 × 297 mm)</option>
          </select>
        </div>
        <div class="modal-actions">
          <button class="btn" id="dtp-cancel">Cancel</button>
          <button class="btn primary" id="dtp-go">Export DTP Files</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    backdrop.querySelector('#dtp-cancel').onclick = () => backdrop.remove();
    backdrop.onclick = (e) => { if (e.target === backdrop) backdrop.remove(); };
    backdrop.querySelector('#dtp-go').onclick = async () => {
      const format = backdrop.querySelector('#dtp-fmt').value;
      const pageSize = backdrop.querySelector('#dtp-size').value;
      backdrop.remove();
      toast('Exporting DTP files…');
      const res = await window.air.exportDtp({ title: base, text: ta.value, srcPath: state.active.path, pageSize, format });
      if (res.ok) toast('DTP files exported next to transcript ✓', 'green');
      else toast('DTP export failed: ' + res.error, 'red');
    };
  };

  function confirmFullRewriteModal() {
    const isMac = /Mac/i.test(navigator.platform);
    const undoShortcut = isMac ? '⌘ + Z' : 'Ctrl + Z';
    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML = `
        <div class="modal-card" style="width:460px;max-width:92vw;">
          <h2 style="margin-bottom:8px;">Rewrite entire transcript?</h2>
          <p style="margin:0 0 12px;color:var(--text-primary);font-size:14px;line-height:1.55;">
            No text is selected, so the <strong>entire transcription</strong> will be rewritten into smooth book narrative. Every detail, name, date, and remark will be preserved without omitting anything.
          </p>
          <p style="margin:0 0 14px;color:var(--text-secondary);font-size:13px;line-height:1.5;">
            You can reverse this anytime with <strong>${undoShortcut}</strong> (Undo).
          </p>
          <div style="padding:10px 12px;border-radius:10px;background:var(--accent-soft);border:1px solid var(--accent-container);font-size:12.5px;color:var(--text-secondary);line-height:1.45;">
            <strong style="color:var(--accent);">Hint:</strong> You can select a specific part of the conversation to rewrite only that section.
          </div>
          <div class="modal-actions" style="margin-top:18px;display:flex;justify-content:flex-end;gap:8px;">
            <button class="btn small" id="rw-cancel">Cancel</button>
            <button class="btn small primary" id="rw-confirm">Rewrite Entire Transcript</button>
          </div>
        </div>`;
      const finish = (ok) => { backdrop.remove(); resolve(ok); };
      backdrop.querySelector('#rw-cancel').onclick = () => finish(false);
      backdrop.querySelector('#rw-confirm').onclick = () => finish(true);
      backdrop.onclick = (e) => { if (e.target === backdrop) finish(false); };
      document.body.appendChild(backdrop);
    });
  }

  document.getElementById('btn-ai-assist').onclick = async () => {
    if (state.editorMode !== 'text') return toast('Switch to Text Mode and select the lines to rewrite');
    let start = ta.selectionStart ?? 0;
    let end = ta.selectionEnd ?? 0;
    let selectedRaw = ta.value.slice(start, end);
    let selectedText = selectedRaw.trim();
    let isFullDoc = false;
    if (!selectedText) {
      if (!ta.value.trim()) return toast('This transcript is empty');
      const confirmed = await confirmFullRewriteModal();
      if (!confirmed) return;
      isFullDoc = true;
      start = 0;
      end = ta.value.length;
      selectedRaw = ta.value;
      selectedText = ta.value.trim();
    }
    const aiBtn = document.getElementById('btn-ai-assist');
    const prevHtml = aiBtn.innerHTML;
    aiBtn.disabled = true;
    aiBtn.innerHTML = `${ICON.sparkle} ${isFullDoc ? 'Rewriting all…' : 'Rewriting…'}`;

    // Pixel-exact mirror overlay matching textarea typography; hide textarea text underneath to eliminate ghosting
    const editorMain = ta.closest('.editor-main');
    const mirror = document.createElement('div');
    if (editorMain) {
      const cs = getComputedStyle(ta);
      mirror.className = 'editor-ai-mirror';
      mirror.style.left = ta.offsetLeft + 'px';
      mirror.style.top = ta.offsetTop + 'px';
      mirror.style.width = ta.offsetWidth + 'px';
      mirror.style.height = ta.offsetHeight + 'px';
      mirror.style.padding = cs.padding;
      mirror.style.borderWidth = cs.borderWidth;
      mirror.style.boxSizing = cs.boxSizing;
      mirror.style.fontFamily = cs.fontFamily;
      mirror.style.fontSize = cs.fontSize;
      mirror.style.fontWeight = cs.fontWeight;
      mirror.style.lineHeight = cs.lineHeight;
      mirror.style.letterSpacing = cs.letterSpacing;
      mirror.style.textAlign = cs.textAlign;
      mirror.style.overflowY = (ta.scrollHeight > ta.clientHeight) ? 'scroll' : 'hidden';
      mirror.innerHTML = `${escapeHtml(ta.value.slice(0, start))}<span class="ai-rewriting-shimmer">${escapeHtml(selectedRaw)}</span>${escapeHtml(ta.value.slice(end))}`;
      editorMain.appendChild(mirror);
      mirror.scrollTop = ta.scrollTop;
      ta.classList.add('ai-mirror-active');
    }

    try {
      await window.air.saveSnapshot(state.active.path, ta.value);
      const contextBefore = isFullDoc ? '' : ta.value.slice(Math.max(0, start - 900), start).trim();
      const contextAfter = isFullDoc ? '' : ta.value.slice(end, Math.min(ta.value.length, end + 500)).trim();
      const res = await window.air.rewriteForBook({ selectedText, contextBefore, contextAfter, fullDocument: isFullDoc });
      if (res?.ok && res.text) {
        // Extra renderer-side safety guard: never overwrite user text with a truncated stub
        if (selectedText.length >= 180 && res.text.trim().length < Math.floor(selectedText.length * 0.35)) {
          toast('AI Rewrite returned incomplete text — original text kept safe.', 'red');
          return;
        }
        const prevScroll = ta.scrollTop;
        // Use execCommand('insertText') when possible so native Ctrl+Z / ⌘+Z Undo works cleanly!
        ta.focus({ preventScroll: true });
        ta.setSelectionRange(start, end);
        let replaced = false;
        try { replaced = document.execCommand('insertText', false, res.text); } catch {}
        if (!replaced) {
          const before = ta.value.slice(0, start);
          const after = ta.value.slice(end);
          ta.value = before + res.text + after;
        }
        ta.focus({ preventScroll: true });
        ta.setSelectionRange(start, isFullDoc ? start : start + res.text.length);
        ta.scrollTop = prevScroll;
        requestAnimationFrame(() => { ta.scrollTop = prevScroll; });
        scheduleSave();
        const isMac = /Mac/i.test(navigator.platform);
        toast(isFullDoc
          ? `Entire transcript rewritten ✓ (${isMac ? '⌘+Z' : 'Ctrl+Z'} to undo)`
          : `Rewritten into book narrative ✓ (${isMac ? '⌘+Z' : 'Ctrl+Z'} to undo)`, 'green');
      } else {
        toast('AI Rewrite stopped — original text kept safe: ' + (res?.error || 'unknown error'), 'red');
      }
    } finally {
      ta.classList.remove('ai-mirror-active');
      mirror.remove();
      aiBtn.disabled = false;
      aiBtn.innerHTML = prevHtml;
    }
  };

  const bvBtnInit = document.getElementById('btn-book-view');
  if (bvBtnInit && !IS_EDITOR_DECK && state.dualBookMode) {
    bvBtnInit.classList.add('dual-book-live');
    bvBtnInit.innerHTML = `${ICON.book} Book Live`;
    bvBtnInit.title = 'Live 3D Book View is open on the bigger screen — click to close';
  }
  bvBtnInit.onclick = () => {
    if (state.dual.active && !IS_EDITOR_DECK) {
      if (state.dualBookMode) exitDualBookMode(true);
      else enterDualBookMode(state.active, ta.value);
      return;
    }
    if (state.dual.active && IS_EDITOR_DECK) {
      // Tell mainWindow to become Editor + Sidebar, while big screen displays clean Book View
      window.air.dualSend({ type: 'dual-book-request', file: state.active, text: ta.value });
    }
    openBookStudio(base, ta.value, state.active.path, {
      dualBook: Boolean(state.dual.active && IS_EDITOR_DECK),
      onTextChange: (updatedText, immediate = false) => {
        if (updatedText === ta.value) return;
        ta.value = updatedText;
        if (state.editorMode === 'segments') renderSegmentCards();
        if (IS_EDITOR_DECK && state.dual.active) {
          window.air.dualSend({ type: 'book-live-text', path: state.active.path, text: updatedText });
        }
        if (immediate) saveNow();
        else scheduleSave();
      },
      onClose: (notifyRemote) => {
        if (IS_EDITOR_DECK && state.dual.active && notifyRemote !== false) {
          window.air.dualSend({ type: 'dual-book-exit' });
        }
      },
    });
  };
  document.getElementById('btn-export').onclick = doExport;

  document.removeEventListener('keydown', keyHandler);
  document.addEventListener('keydown', keyHandler);
}

// ---------- 3D Book Studio & Visual Self-DTP ----------
function openBookStudio(title, rawText, srcPath, opts = {}) {
  const PAGE_SIZES = {
    Demy18: { code: 'Demy18', label: 'Demy 1/8 (Book)', wMm: 138, hMm: 216 },
    A5:     { code: 'A5',     label: 'A5 Paperback',    wMm: 148, hMm: 210 },
    A4:     { code: 'A4',     label: 'A4 Standard',     wMm: 210, hMm: 297 },
  };
  const MARGINS = {
    tight:  { top: 11, side: 11, bot: 11 },
    book:   { top: 15, side: 15, bot: 14 },
    wide:   { top: 20, side: 20, bot: 20 },
  };
  const MM_TO_PX = 96 / 25.4;

  const bookCfg = {
    size: state.settings.bookSize || 'Demy18',
    margin: state.settings.bookMargin || 'book',
    fontPt: Number(state.settings.bookFontPt || 9.5),
    lineHeight: Number(state.settings.bookLineHeight || 1.45),
  };

  let design = {
    customMargins: null,
    titleGapPt: 16,
    paraGapPt: 1.5,
    paraIndentEm: 1.5,
    titleAlign: 'center',
    textAlign: 'justify',
    showBadge: true,
    showHeader: true,
    images: [],
  };

  let docText = String(rawText || '');
  let pages = [];
  let spreadIdx = 0; // Spread 0: Cover/Title (left) + Page 1 (right); Spread k: Page 2k (left) + Page 2k+1 (right)
  let isTurning = false;
  let paginationGen = 0;
  let paginator = null;
  let rafId = 0;
  let designerMode = false;
  let activePageSide = 'right';
  let sel = null; // { type: 'img'|'title', id?, pageIdx }
  let captionEditing = false;
  let activeSnapLines = [];
  const undoStack = [];
  const redoStack = [];
  let saveDesignTimer = 0;
  let textSyncTimer = 0;
  let needsReflow = false;
  let editingSnap = null; // { bodyEl, pageIdx, beforeLines, afterLines }
  let activeBodyEl = null;
  let savedCaretRange = null;

  // Parse blocks once per text version (independent of size/font/margin/spacing)
  let parsedBlocks = parseBlocks(docText);

  const overlay = document.createElement('div');
  overlay.className = 'book-overlay book-entering' + (opts.dualBook ? ' dual-book-clean' : '');
  requestAnimationFrame(() => requestAnimationFrame(() => overlay.classList.remove('book-entering')));
  const ic = {
    alignL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h10M4 18h14"/></svg>',
    alignC: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M7 12h10M5 18h14"/></svg>',
    alignR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M10 12h10M6 18h14"/></svg>',
    alignJ: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    heading: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 4v16M18 4v16M6 12h12"/></svg>',
    quote: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 11H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6c0 2.667-1.333 4.333-4 5M19 11h-4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6c0 2.667-1.333 4.333-4 5"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    pageBreak: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 12h2M10 12h4M18 12h2M6 4h12v4H6zM6 16h12v4H6z"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
    redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14l5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5v0A5.5 5.5 0 0 0 9.5 20H13"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>',
  };

  overlay.innerHTML = `
    <div class="book-topbar">
      <div class="bk-title-wrap" title="${escapeHtml(title)}">
        <span class="bk-title-ic">${ICON.book}</span>
        <span class="bk-title-text">${escapeHtml(title)}</span>
      </div>
      <div class="bk-controls-row">
        <div class="ctl-group" title="Book page size">
          <label class="ctl-lbl">Size</label>
          <select id="bk-size">
            ${Object.values(PAGE_SIZES).map(s => `<option value="${s.code}" ${bookCfg.size === s.code ? 'selected' : ''}>${s.label}</option>`).join('')}
          </select>
        </div>
        <div class="ctl-group" title="Font size">
          <button class="mini" id="bk-font-dec" title="Smaller text">A-</button>
          <span id="bk-font-lbl" style="min-width:34px;text-align:center;font-size:12px;">${bookCfg.fontPt}pt</span>
          <button class="mini" id="bk-font-inc" title="Larger text">A+</button>
        </div>
        <div class="ctl-group" title="Page margins">
          <label class="ctl-lbl">Margins</label>
          <button class="mini ${bookCfg.margin === 'tight' ? 'active' : ''}" data-margin="tight">Tight</button>
          <button class="mini ${bookCfg.margin === 'book' ? 'active' : ''}" data-margin="book">Book</button>
          <button class="mini ${bookCfg.margin === 'wide' ? 'active' : ''}" data-margin="wide">Wide</button>
        </div>
        <div class="ctl-group" title="Line spacing">
          <label class="ctl-lbl">Spacing</label>
          <button class="mini ${bookCfg.lineHeight === 1.45 ? 'active' : ''}" data-lh="1.45">Compact</button>
          <button class="mini ${bookCfg.lineHeight === 1.65 ? 'active' : ''}" data-lh="1.65">Normal</button>
          <button class="mini ${bookCfg.lineHeight === 1.85 ? 'active' : ''}" data-lh="1.85">Airy</button>
        </div>
      </div>
      <div class="bk-actions-row">
        <button class="btn small designer-toggle" id="bk-designer" title="Designer Mode: edit text directly, phonetic typing, Mic, Bold/Italic/Underline, Images &amp; Smart Guides">${ICON.edit}<span>Designer</span></button>
        <span class="book-save-pill" id="bk-save-pill" title="Changes auto-save &amp; sync to editor">Saved ✓</span>
        <button class="btn small primary" id="bk-export-pdf" title="Save Print-Ready PDF">${ICON.printer}<span>Export PDF</span></button>
        <button class="btn small bk-close-btn" id="bk-zen" title="Full-Screen Reading Mode (hide top bar · press Esc or move mouse to top to show)" aria-label="Full-Screen Reading Mode">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
        </button>
        <button class="btn small bk-close-btn" id="bk-close" title="${opts.dualBook ? 'Close Book View' : 'Back to Editor'}" aria-label="Close Book View">✕</button>
      </div>
    </div>
    <div class="book-workspace">
      <div class="book-main-col">
        <div class="book-aux-bars">
          <div class="manglish-bar" id="bk-manglish-bar" style="display:none;"></div>
          <div class="dictation-bar" id="bk-dictation-bar" style="display:none;">
            <span class="mic-dot"></span>
            <span id="bk-dict-status" style="font-weight:600;">Listening… speak in ${escapeHtml(getActiveLang().name)}</span>
            <div class="mic-meter"><div class="mic-meter-fill" id="bk-mic-meter"></div></div>
            <span id="bk-dict-timer" style="font-size:12px;color:var(--text-secondary);font-variant-numeric:tabular-nums;">0:00</span>
            <button class="btn small primary" id="bk-mic-insert">✓ Insert (Alt+M)</button>
            <button class="btn small" id="bk-mic-cancel">✕ Cancel</button>
          </div>
          <div class="find-bar" id="bk-find-bar" style="display:none;">
            <input type="text" id="bk-find-inp" placeholder="Find in book…">
            <input type="text" id="bk-rep-inp" placeholder="Replace with…">
            <button class="btn small" id="bk-find-next">Find Next</button>
            <button class="btn small" id="bk-rep-one">Replace</button>
            <button class="btn small primary" id="bk-rep-all">Replace All</button>
            <button class="btn small" id="bk-find-close">✕</button>
          </div>
        </div>
        <div class="book-stage" id="bk-stage">
          <button class="book-side-arrow left" id="bk-prev" title="Previous spread (←)" aria-label="Previous page">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <div class="book-cover" id="bk-cover">
            <div class="book-spread" id="bk-spread">
              <div class="book-page left" id="bk-left"></div>
              <div class="book-spine-seam"></div>
              <div class="book-page right" id="bk-right"></div>
              <div class="page-hotspot left" id="bk-hot-left" title="Previous page"></div>
              <div class="page-hotspot right" id="bk-hot-right" title="Next page"></div>
              <div class="bk-design-hud" id="bk-design-hud" style="display:none;"></div>
            </div>
          </div>
          <button class="book-side-arrow right" id="bk-next" title="Next spread (→)" aria-label="Next page">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
          </button>
          <div class="book-page-pill" id="bk-counter">Pages 1 / 1</div>
          <div class="bk-zen-hover-zone" id="bk-zen-zone" title="Move here to show controls"></div>
        </div>
      </div>

      <aside class="book-designer-bar" id="bk-designer-bar" aria-label="Designer Inspector">
        <div class="ins-head">
          <span class="ins-title">${ICON.edit}<span>Designer Tools</span></span>
          <div class="ins-history">
            <button class="bd-btn icon-only" id="bd-undo" disabled title="Undo (Ctrl+Z)">${ICON.undo}</button>
            <button class="bd-btn icon-only" id="bd-redo" disabled title="Redo (Ctrl+Y)">${ic.redo}</button>
          </div>
        </div>

        <div class="ins-body">
          <div class="ins-card">
            <div class="ins-label">AI &amp; Writing</div>
            <button class="bd-btn ins-full ai-rewrite-btn" id="bd-ai-assist" title="AI Rewrite: rewrite selected text or entire book into smooth first-person prose">${ICON.sparkle}<span>AI Rewrite</span></button>
            <div class="ins-grid-2">
              <button class="bd-btn" id="bd-manglish" style="${getActiveLang().itc ? '' : 'display:none;'}" title="${escapeHtml(getActiveLang().kbLabel || 'Translit')} phonetic typing (Ctrl+M)">${escapeHtml(getActiveLang().kbLabel || 'Translit')}: ${getActiveLang().itc ? 'ON' : 'OFF'}</button>
              <button class="bd-btn" id="bd-mic" title="Voice dictate ${escapeHtml(getActiveLang().name)} at cursor (Alt+M)">${ICON.mic}<span>Mic</span></button>
            </div>
            <button class="bd-btn ins-full" id="bd-find" title="Find &amp; Replace across book (Ctrl+F)">${ICON.search}<span>Find &amp; Replace</span></button>
          </div>

          <div class="ins-card">
            <div class="ins-label">Text &amp; Alignment</div>
            <div class="ins-seg-4">
              <button class="bd-btn fmt" id="bd-bold" title="Bold (Ctrl+B)"><b>B</b></button>
              <button class="bd-btn fmt" id="bd-italic" title="Italic (Ctrl+I)"><i>I</i></button>
              <button class="bd-btn fmt" id="bd-underline" title="Underline (Ctrl+U)"><u>U</u></button>
              <button class="bd-btn fmt" id="bd-clearfmt" title="Clear formatting on selection">Tx</button>
            </div>
            <div class="ins-seg-4">
              <button class="bd-btn icon-only" id="bd-al-left" title="Align Left (Ctrl+Shift+L)">${ic.alignL}</button>
              <button class="bd-btn icon-only" id="bd-al-center" title="Align Center (Ctrl+Shift+E)">${ic.alignC}</button>
              <button class="bd-btn icon-only" id="bd-al-right" title="Align Right (Ctrl+Shift+R)">${ic.alignR}</button>
              <button class="bd-btn icon-only" id="bd-al-justify" title="Justify (Ctrl+Shift+J)">${ic.alignJ}</button>
            </div>
            <button class="bd-btn ins-full" id="bd-style-btn" title="Line spacing, paragraph spacing, indent &amp; headers">${ic.sliders}<span>Typography &amp; Layout</span></button>
          </div>

          <div class="ins-card">
            <div class="ins-label">Structure</div>
            <div class="ins-grid-2">
              <button class="bd-btn" id="bd-heading" title="Toggle Chapter Heading (Ctrl+Shift+H)">${ic.heading}<span>Chapter</span></button>
              <button class="bd-btn" id="bd-quote" title="Toggle centered Quote / Epigraph">${ic.quote}<span>Quote</span></button>
              <button class="bd-btn" id="bd-bullet" title="Toggle Bullet list">${ic.list}<span>List</span></button>
              <button class="bd-btn" id="bd-pagebreak" title="Insert manual Page Break (Ctrl+Enter)">${ic.pageBreak}<span>Break</span></button>
            </div>
          </div>

          <div class="ins-card">
            <div class="ins-label">Media &amp; Layout</div>
            <button class="bd-btn ins-full" id="bd-add-img" title="Import an image onto the page (or drag &amp; drop)">${ic.image}<span>Insert Image</span></button>
            <button class="bd-btn ins-full warn" id="bd-reflow" style="display:none;" title="Rebalance text across pages after edits">${ICON.refresh}<span>Reflow Pages</span></button>
            <button class="bd-btn ins-full" id="bd-reset-sample" title="Reset typography &amp; margins to Sample Book layout">${ICON.sparkle}<span>Sample Book Preset</span></button>
          </div>
        </div>

        <div class="book-designer-hint" id="bk-designer-hint">Click any page text to edit · Ctrl+B/I/U${getActiveLang().itc ? ` · Ctrl+M ${escapeHtml(getActiveLang().kbLabel)}` : ''} · Alt+M Mic</div>
      </aside>
    </div>

    <div class="bk-style-pop" id="bk-style-pop">
      <div class="bk-style-row">
        <label>Line Spacing</label>
        <div class="bk-style-pills" id="bsp-lh">
          <button data-v="1.35">Tight</button>
          <button data-v="1.45">1.45</button>
          <button data-v="1.65">1.65</button>
          <button data-v="1.85">Airy</button>
        </div>
      </div>
      <div class="bk-style-row">
        <label>Para Spacing</label>
        <div class="bk-style-pills" id="bsp-pg">
          <button data-v="0">0pt</button>
          <button data-v="1.5">1.5pt</button>
          <button data-v="6">6pt</button>
          <button data-v="10">10pt</button>
        </div>
      </div>
      <div class="bk-style-row">
        <label>First-Line Indent</label>
        <div class="bk-style-pills" id="bsp-ind">
          <button data-v="1.5">Indent</button>
          <button data-v="0">None</button>
        </div>
      </div>
      <div class="bk-style-row">
        <label>Body Align</label>
        <div class="bk-style-pills" id="bsp-align">
          <button data-v="justify">Justify</button>
          <button data-v="left">Left</button>
        </div>
      </div>
      <div class="bk-style-row">
        <label>Title Align</label>
        <div class="bk-style-pills" id="bsp-talign">
          <button data-v="left">Left</button>
          <button data-v="center">Center</button>
          <button data-v="right">Right</button>
        </div>
      </div>
      <div class="bk-style-row">
        <label>Book Chromes</label>
        <div class="bk-style-pills">
          <button id="bsp-badge">No. Badge</button>
          <button id="bsp-header">Header</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  const stageEl = overlay.querySelector('#bk-stage');
  const coverEl = overlay.querySelector('#bk-cover');
  const spreadEl = overlay.querySelector('#bk-spread');
  const leftEl = overlay.querySelector('#bk-left');
  const rightEl = overlay.querySelector('#bk-right');
  const hudEl = overlay.querySelector('#bk-design-hud');
  const counterEl = overlay.querySelector('#bk-counter');
  const prevBtn = overlay.querySelector('#bk-prev');
  const nextBtn = overlay.querySelector('#bk-next');
  const undoBtn = overlay.querySelector('#bd-undo');
  const redoBtn = overlay.querySelector('#bd-redo');
  const designerBtn = overlay.querySelector('#bk-designer');
  const savePill = overlay.querySelector('#bk-save-pill');
  const reflowBtn = overlay.querySelector('#bd-reflow');
  const stylePop = overlay.querySelector('#bk-style-pop');
  const styleBtn = overlay.querySelector('#bd-style-btn');

  function getSpec() {
    const sz = PAGE_SIZES[bookCfg.size] || PAGE_SIZES.Demy18;
    const baseMg = MARGINS[bookCfg.margin] || MARGINS.book;
    const mg = design.customMargins || baseMg;
    return {
      code: sz.code,
      wMm: sz.wMm,
      hMm: sz.hMm,
      padTopMm: mg.top ?? baseMg.top,
      padSideMm: mg.side ?? baseMg.side,
      padBotMm: mg.bot ?? baseMg.bot,
      fontPt: bookCfg.fontPt,
      lineHeight: bookCfg.lineHeight,
      paraGapPt: design.paraGapPt,
      paraIndentEm: design.paraIndentEm,
      titleGapPt: design.titleGapPt,
      titleAlign: design.titleAlign,
      textAlign: design.textAlign,
      showBadge: design.showBadge,
      showHeader: design.showHeader,
    };
  }

  function applyDesignCssVars() {
    overlay.style.setProperty('--bk-title-gap', `${design.titleGapPt}pt`);
    overlay.style.setProperty('--bk-para-gap', `${design.paraGapPt}pt`);
    overlay.style.setProperty('--bk-para-indent', `${design.paraIndentEm}em`);
    overlay.style.setProperty('--bk-title-align', design.titleAlign);
    overlay.style.setProperty('--bk-badge-align', design.titleAlign === 'left' ? 'flex-start' : design.titleAlign === 'right' ? 'flex-end' : 'center');
    overlay.style.setProperty('--bk-text-align', design.textAlign);
    overlay.classList.toggle('no-header', design.showHeader === false);
    overlay.classList.toggle('no-badge', design.showBadge === false);
  }
  applyDesignCssVars();

  function updateUndoRedoButtons() {
    if (undoBtn) undoBtn.disabled = undoStack.length === 0;
    if (redoBtn) redoBtn.disabled = redoStack.length === 0;
  }

  function pushUndo() {
    undoStack.push(JSON.stringify({ text: docText, design, cfg: { ...bookCfg } }));
    if (undoStack.length > 35) undoStack.shift();
    redoStack.length = 0;
    updateUndoRedoButtons();
  }

  function setSaveStatus(dirty, label) {
    if (!savePill) return;
    savePill.classList.toggle('dirty', !!dirty);
    savePill.textContent = label || (dirty ? 'Saving…' : 'Saved ✓');
  }

  function syncTextToParent(immediate = false) {
    if (!opts.onTextChange) return;
    if (textSyncTimer) clearTimeout(textSyncTimer);
    setSaveStatus(true, immediate ? 'Saving…' : 'Syncing…');
    if (immediate) {
      opts.onTextChange(docText, true);
      setSaveStatus(false, 'Saved ✓');
      return;
    }
    textSyncTimer = setTimeout(() => {
      opts.onTextChange(docText, false);
      setSaveStatus(false, 'Saved ✓');
    }, 320);
  }

  function scheduleSaveDesign(immediate = false) {
    if (!srcPath || !window.air.saveBookDesign) return;
    if (saveDesignTimer) clearTimeout(saveDesignTimer);
    const payload = { ...design, bookSize: bookCfg.size, bookMargin: bookCfg.margin, bookFontPt: bookCfg.fontPt, bookLineHeight: bookCfg.lineHeight };
    if (immediate) {
      window.air.saveBookDesign(srcPath, payload).catch(() => {});
      return;
    }
    saveDesignTimer = setTimeout(() => {
      window.air.saveBookDesign(srcPath, payload).catch(() => {});
    }, 280);
  }

  function syncToolbarFromCfg() {
    overlay.querySelector('#bk-font-lbl').textContent = `${bookCfg.fontPt}pt`;
    overlay.querySelector('#bk-size').value = bookCfg.size;
    overlay.querySelectorAll('[data-margin]').forEach(b => {
      b.classList.toggle('active', !design.customMargins && b.dataset.margin === bookCfg.margin);
    });
    overlay.querySelectorAll('[data-lh]').forEach(b => {
      b.classList.toggle('active', Math.abs(parseFloat(b.dataset.lh) - bookCfg.lineHeight) < 0.01);
    });
    // Sync Aa Style popover active states too
    const setPopActive = (id, matchFn) => {
      stylePop?.querySelectorAll(`#${id} button`).forEach(b => b.classList.toggle('active', matchFn(b)));
    };
    setPopActive('bsp-lh', b => Math.abs(parseFloat(b.dataset.v) - bookCfg.lineHeight) < 0.02);
    setPopActive('bsp-pg', b => parseFloat(b.dataset.v) === design.paraGapPt);
    setPopActive('bsp-ind', b => parseFloat(b.dataset.v) === design.paraIndentEm);
    setPopActive('bsp-align', b => b.dataset.v === design.textAlign);
    setPopActive('bsp-talign', b => b.dataset.v === design.titleAlign);
    stylePop?.querySelector('#bsp-badge')?.classList.toggle('active', design.showBadge !== false);
    stylePop?.querySelector('#bsp-header')?.classList.toggle('active', design.showHeader !== false);
  }

  // ---- Token-aware Inline Markdown Parser & Serializer (**bold**, *italic*, <u>underline</u>) ----
  function parseInlineRuns(text) {
    const runs = [];
    let b = false, i = false, u = false, buf = '';
    const flush = () => { if (buf) { runs.push({ t: buf, b, i, u }); buf = ''; } };
    const s = String(text || '');
    for (let k = 0; k < s.length; k++) {
      if (s.startsWith('***', k)) { flush(); b = !b; i = !i; k += 2; continue; }
      if (s.startsWith('**', k)) { flush(); b = !b; k += 1; continue; }
      if (s[k] === '*' && (i || s.indexOf('*', k + 1) > k)) { flush(); i = !i; continue; }
      if (s.startsWith('<u>', k)) { flush(); u = true; k += 2; continue; }
      if (s.startsWith('</u>', k)) { flush(); u = false; k += 3; continue; }
      buf += s[k];
    }
    flush();
    return runs;
  }

  function inlineMdToHtml(text) {
    return parseInlineRuns(text).map(r => {
      let h = escapeHtml(r.t);
      if (r.b) h = `<strong>${h}</strong>`;
      if (r.i) h = `<em>${h}</em>`;
      if (r.u) h = `<u>${h}</u>`;
      return h;
    }).join('');
  }

  function tokenizeInlineWords(text) {
    const hasFmt = /(\*\*|\*|<u>|<\/u>)/.test(text);
    if (!hasFmt) {
      return { hasFmt: false, words: text ? text.trim().split(/\s+/).filter(Boolean) : [] };
    }
    const runs = parseInlineRuns(text);
    const wordUnits = [];
    let curUnit = [];
    const pushCur = () => { if (curUnit.length) { wordUnits.push(curUnit); curUnit = []; } };
    for (const r of runs) {
      const parts = r.t.split(/(\s+)/);
      for (const part of parts) {
        if (!part) continue;
        if (/^\s+$/.test(part)) pushCur();
        else curUnit.push({ t: part, b: r.b, i: r.i, u: r.u });
      }
    }
    pushCur();
    return { hasFmt: true, words: wordUnits };
  }

  function renderWordUnitsToHtml(units) {
    // Merge adjacent identical styling across space boundaries for crisp HTML
    const flatRuns = [];
    for (let idx = 0; idx < units.length; idx++) {
      if (idx > 0) flatRuns.push({ t: ' ', b: false, i: false, u: false, isSpace: true });
      const unit = units[idx];
      if (typeof unit === 'string') {
        flatRuns.push({ t: unit, b: false, i: false, u: false });
      } else {
        for (const seg of unit) flatRuns.push(seg);
      }
    }
    // Bridge spaces if both neighbors share same style (cleaner HTML & selection behavior)
    for (let j = 1; j < flatRuns.length - 1; j++) {
      if (flatRuns[j].isSpace) {
        const L = flatRuns[j - 1], R = flatRuns[j + 1];
        flatRuns[j].b = L.b && R.b;
        flatRuns[j].i = L.i && R.i;
        flatRuns[j].u = L.u && R.u;
      }
    }
    const grouped = [];
    for (const r of flatRuns) {
      const prev = grouped[grouped.length - 1];
      if (prev && prev.b === r.b && prev.i === r.i && prev.u === r.u) {
        prev.t += r.t;
      } else {
        grouped.push({ t: r.t, b: r.b, i: r.i, u: r.u });
      }
    }
    return grouped.map(g => {
      let h = escapeHtml(g.t);
      if (g.b) h = `<strong>${h}</strong>`;
      if (g.i) h = `<em>${h}</em>`;
      if (g.u) h = `<u>${h}</u>`;
      return h;
    }).join('');
  }

  function wordUnitsToMd(units) {
    const flat = [];
    for (let idx = 0; idx < units.length; idx++) {
      if (idx > 0) flat.push({ t: ' ', b: false, i: false, u: false, isSpace: true });
      const unit = units[idx];
      if (typeof unit === 'string') flat.push({ t: unit, b: false, i: false, u: false });
      else for (const seg of unit) flat.push(seg);
    }
    for (let j = 1; j < flat.length - 1; j++) {
      if (flat[j].isSpace) {
        flat[j].b = flat[j - 1].b && flat[j + 1].b;
        flat[j].i = flat[j - 1].i && flat[j + 1].i;
        flat[j].u = flat[j - 1].u && flat[j + 1].u;
      }
    }
    const grouped = [];
    for (const r of flat) {
      const prev = grouped[grouped.length - 1];
      if (prev && prev.b === r.b && prev.i === r.i && prev.u === r.u) prev.t += r.t;
      else grouped.push({ t: r.t, b: r.b, i: r.i, u: r.u });
    }
    return grouped.map(g => {
      let s = g.t;
      if (g.u) s = `<u>${s}</u>`;
      if (g.b && g.i) s = `***${s}***`;
      else if (g.b) s = `**${s}**`;
      else if (g.i) s = `*${s}*`;
      return s;
    }).join('');
  }

  function parseBlocks(text) {
    const blocks = [];
    let chCounter = 0;
    let prevWasHeading = false;
    for (const raw of String(text || '').split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const idx = blocks.length;
      if (line === '---' || line === '<!-- pagebreak -->') {
        blocks.push({ idx, kind: 'pagebreak', rawLine: '---', words: [], text: '' });
        prevWasHeading = false;
        continue;
      }
      if (line.startsWith('# ') || line.startsWith('## ')) {
        const rawHeading = line.replace(/^#{1,2}\s+/, '').trim();
        const chMatch = /^(?:(?:Chapter|അദ്ധ്യായം|അധ്യായം)\s*)?(\d+)(?:\s*[.:)\-–—]\s*|\s+)(.+)$/i.exec(rawHeading);
        let chNum;
        let chTitle;
        if (chMatch) {
          chNum = parseInt(chMatch[1], 10);
          chCounter = chNum;
          chTitle = chMatch[2].trim();
        } else {
          chCounter += 1;
          chNum = chCounter;
          chTitle = rawHeading;
        }
        blocks.push({
          idx,
          kind: 'h2',
          chNum,
          chPrefixMatch: chMatch ? chMatch[1] : null,
          rawLine: line,
          text: chTitle,
          html: `<div class="ch-badge-wrap" contenteditable="false"><div class="ch-badge">${chNum}</div></div><h2 data-blk="${idx}" data-kind="h2">${inlineMdToHtml(chTitle)}</h2>`,
        });
        prevWasHeading = true;
      } else if (line.startsWith('> ')) {
        const ep = line.slice(2).trim();
        blocks.push({
          idx,
          kind: 'epigraph',
          rawLine: line,
          text: ep,
          html: `<p class="ch-epigraph" data-blk="${idx}" data-kind="epigraph">${inlineMdToHtml(ep)}</p>`,
        });
        prevWasHeading = false;
      } else if (prevWasHeading && line.startsWith('<u>') && line.endsWith('</u>') && line.indexOf('</u>', 3) === line.length - 4) {
        const sub = line.slice(3, -4).trim();
        blocks.push({
          idx,
          kind: 'sub',
          rawLine: line,
          text: sub,
          html: `<p class="book-sub" data-blk="${idx}" data-kind="sub">${escapeHtml(sub)}</p>`,
        });
        prevWasHeading = false;
      } else {
        prevWasHeading = false;
        let align = '';
        let contentLine = line;
        const alM = /^\[align:(left|center|right|justify)\]\s*(.*)$/i.exec(line);
        if (alM) {
          align = alM[1].toLowerCase();
          contentLine = alM[2];
        }
        const bm = /^\*\*(.+?):\*\*\s*(.*)$/.exec(contentLine);
        if (bm && !bm[1].includes(' ')) {
          const sp = bm[1].trim();
          const body = bm[2].trim();
          const tok = tokenizeInlineWords(body);
          blocks.push({
            idx,
            kind: 'speaker',
            speaker: sp,
            align,
            rawLine: line,
            text: body,
            hasFmt: tok.hasFmt,
            words: tok.words,
          });
        } else if (bm && /^(?:വ്യക്തി|Speaker)\s*\d+$/i.test(bm[1].trim())) {
          const sp = bm[1].trim();
          const body = bm[2].trim();
          const tok = tokenizeInlineWords(body);
          blocks.push({
            idx,
            kind: 'speaker',
            speaker: sp,
            align,
            rawLine: line,
            text: body,
            hasFmt: tok.hasFmt,
            words: tok.words,
          });
        } else {
          const tok = tokenizeInlineWords(contentLine);
          blocks.push({
            idx,
            kind: 'p',
            align,
            rawLine: line,
            text: contentLine,
            hasFmt: tok.hasFmt,
            words: tok.words,
          });
        }
      }
    }
    return blocks;
  }

  function makeSliceEl(blk, wordEnd, wordStart = 0) {
    const p = document.createElement('p');
    if (wordStart > 0) p.className = 'cont';
    if (blk.align) {
      p.classList.add(`al-${blk.align}`);
      p.dataset.align = blk.align;
    }
    p.dataset.blk = String(blk.idx);
    p.dataset.kind = blk.kind;
    p.dataset.wstart = String(wordStart);
    p.dataset.wend = String(wordEnd);
    if (blk.speaker) p.dataset.speaker = blk.speaker;

    const slice = blk.words.slice(wordStart, wordEnd);
    if (!slice.length) return p;

    if (blk.kind === 'speaker' && wordStart === 0) {
      const bodyHtml = blk.hasFmt ? renderWordUnitsToHtml(slice) : escapeHtml(slice.join(' '));
      p.innerHTML = `<span class="sp">${escapeHtml(blk.speaker)}:</span> ${bodyHtml}`;
    } else if (blk.hasFmt) {
      p.innerHTML = renderWordUnitsToHtml(slice);
    } else {
      p.textContent = slice.join(' ');
    }
    return p;
  }

  function updateSliceEl(pEl, blk, wordEnd, wordStart = 0) {
    pEl.dataset.wend = String(wordEnd);
    const slice = blk.words.slice(wordStart, wordEnd);
    if (blk.kind === 'speaker' && wordStart === 0) {
      const bodyHtml = blk.hasFmt ? renderWordUnitsToHtml(slice) : escapeHtml(slice.join(' '));
      pEl.innerHTML = `<span class="sp">${escapeHtml(blk.speaker)}:</span> ${bodyHtml}`;
    } else if (blk.hasFmt) {
      pEl.innerHTML = renderWordUnitsToHtml(slice);
    } else {
      pEl.textContent = slice.join(' ');
    }
  }

  function makeFigureEl(im, bodyW) {
    const fig = document.createElement('figure');
    fig.className = `bk-fig wrap-${im.wrap || 'right'}${im.border ? ' has-border' : ''}`;
    fig.dataset.imgId = im.id;
    fig.setAttribute('contenteditable', 'false');
    fig.style.width = `${Math.max(40, Math.round((im.wPct || 0.44) * bodyW))}px`;
    const imgEl = document.createElement('img');
    imgEl.src = im.fileUrl;
    if (im.aspect > 0) imgEl.style.aspectRatio = String(im.aspect);
    fig.appendChild(imgEl);
    if (im.caption) {
      const cap = document.createElement('figcaption');
      cap.textContent = im.caption;
      fig.appendChild(cap);
    }
    return fig;
  }

  function updateScale() {
    const spec = getSpec();
    const physW = Math.round(spec.wMm * MM_TO_PX);
    const physH = Math.round(spec.hMm * MM_TO_PX);
    const availW = Math.max(300, stageEl.clientWidth - 96);
    const availH = Math.max(300, stageEl.clientHeight - 20);
    // Remove artificial 1.15 cap so the book fills any screen (13" laptop, 27" monitor, 4K)
    const scale = Math.min(availW / (physW * 2 + 18), availH / (physH + 16), 2.6);
    coverEl.style.zoom = String(Math.max(0.35, scale));
    if (designerMode) requestAnimationFrame(syncDesignHud);
  }

  function cleanupPaginator() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (paginator && paginator.measurer) {
      paginator.measurer.remove();
    }
    paginator = null;
  }

  function createPaginator() {
    const spec = getSpec();
    const physW = Math.round(spec.wMm * MM_TO_PX);
    const physH = Math.round(spec.hMm * MM_TO_PX);
    const padTop = Math.round(spec.padTopMm * MM_TO_PX);
    const padSide = Math.round(spec.padSideMm * MM_TO_PX);
    const padBot = Math.round(spec.padBotMm * MM_TO_PX);

    for (const pEl of [leftEl, rightEl]) {
      pEl.style.width = physW + 'px';
      pEl.style.height = physH + 'px';
      pEl.style.padding = `${padTop}px ${padSide}px ${padBot}px ${padSide}px`;
    }
    updateScale();

    const measurer = document.createElement('div');
    measurer.className = 'book-page right is-chapter';
    measurer.style.cssText = `position:fixed;left:-9999px;top:-9999px;visibility:hidden;width:${physW}px;height:${physH}px;padding:${padTop}px ${padSide}px ${padBot}px ${padSide}px;`;
    measurer.innerHTML = `
      <div class="bp-head">${escapeHtml(title)}</div>
      <div class="bp-body" style="font-size:${spec.fontPt}pt;line-height:${spec.lineHeight};"></div>
      <div class="bp-foot"><span class="bp-foot-bar"></span><span class="bp-foot-orn"><span class="bp-foot-lines"></span><span class="bp-foot-num">1</span><span class="bp-foot-lines"></span></span><span class="bp-foot-bar"></span></div>`;
    overlay.appendChild(measurer);
    const mBody = measurer.querySelector('.bp-body');

    const stateObj = {
      gen: paginationGen,
      measurer,
      mBody,
      builtPages: [],
      checkpoints: [],
      blockIdx: 0,
      wordOffset: 0,
      curHeader: title,
      curIsChapter: true,
      hasContent: false,
      pagePrepared: false,
      centerQueue: [],
      done: false,
    };

    const setChapterClass = (isCh) => {
      stateObj.curIsChapter = isCh;
      measurer.classList.toggle('is-chapter', isCh);
    };

    const recordCheckpoint = () => {
      const idx = stateObj.builtPages.length;
      stateObj.checkpoints[idx] = {
        blockIdx: stateObj.blockIdx,
        wordOffset: stateObj.wordOffset,
        curHeader: stateObj.curHeader,
        curIsChapter: stateObj.curIsChapter,
      };
    };

    const preparePage = () => {
      if (stateObj.pagePrepared) return;
      stateObj.pagePrepared = true;
      const curPageIdx = stateObj.builtPages.length;
      recordCheckpoint();
      mBody.innerHTML = '';

      const pageImgs = design.images.filter(im => im.pageIdx === curPageIdx);
      if (!pageImgs.length) {
        stateObj.centerQueue = [];
        return;
      }

      const bodyW = mBody.clientWidth || (physW - padSide * 2);
      const bodyH = mBody.clientHeight || (physH - padTop - padBot - 40);

      for (const [side, cls] of [['left', 'l'], ['right', 'r']]) {
        const list = pageImgs.filter(im => (im.wrap || 'right') === side).sort((a, b) => (a.yPct || 0) - (b.yPct || 0));
        let curTop = 0;
        for (const im of list) {
          const figW = Math.max(40, Math.round((im.wPct || 0.44) * bodyW));
          const figH = Math.round(figW / (im.aspect || 1.33)) + (im.caption ? 20 : 0) + 12;
          const targetY = Math.max(curTop, Math.min(Math.round((im.yPct || 0) * bodyH), Math.max(0, bodyH - Math.min(figH, bodyH * 0.6))));
          const delta = Math.max(0, targetY - curTop);
          if (delta > 2) {
            const sp = document.createElement('span');
            sp.className = `bk-fsp ${cls}`;
            sp.setAttribute('contenteditable', 'false');
            sp.style.height = `${delta}px`;
            mBody.appendChild(sp);
          }
          mBody.appendChild(makeFigureEl(im, bodyW));
          curTop = targetY + figH;
        }
      }

      stateObj.centerQueue = pageImgs
        .filter(im => im.wrap === 'center')
        .sort((a, b) => (a.yPct || 0) - (b.yPct || 0))
        .map(im => ({ im, targetY: Math.round((im.yPct || 0) * (mBody.clientHeight || bodyH)) }));
    };

    const flushRemainingCenterImgs = () => {
      if (!stateObj.centerQueue.length) return;
      const bodyW = mBody.clientWidth || (physW - padSide * 2);
      while (stateObj.centerQueue.length) {
        const nextC = stateObj.centerQueue[0];
        const fig = makeFigureEl(nextC.im, bodyW);
        mBody.appendChild(fig);
        if (mBody.scrollHeight > mBody.clientHeight + 1 && stateObj.hasContent) {
          fig.remove();
          break;
        }
        stateObj.centerQueue.shift();
        stateObj.hasContent = true;
      }
    };

    const maybeInsertCenterImg = () => {
      if (!stateObj.centerQueue.length) return;
      const bodyW = mBody.clientWidth || (physW - padSide * 2);
      while (stateObj.centerQueue.length && mBody.scrollHeight >= stateObj.centerQueue[0].targetY - 12) {
        const nextC = stateObj.centerQueue[0];
        const fig = makeFigureEl(nextC.im, bodyW);
        mBody.appendChild(fig);
        if (mBody.scrollHeight > mBody.clientHeight + 1 && stateObj.hasContent) {
          fig.remove();
          return;
        }
        stateObj.centerQueue.shift();
        stateObj.hasContent = true;
      }
    };

    const pushPage = () => {
      flushRemainingCenterImgs();
      stateObj.builtPages.push({
        header: stateObj.curHeader,
        isChapter: stateObj.curIsChapter,
        html: mBody.innerHTML,
      });
      mBody.innerHTML = '';
      stateObj.hasContent = false;
      stateObj.pagePrepared = false;
      stateObj.centerQueue = [];
      setChapterClass(false);
    };

    stateObj.rewindToPage = (fromPageIdx) => {
      const idx = Math.max(0, Math.min(fromPageIdx, stateObj.checkpoints.length - 1));
      const cp = stateObj.checkpoints[idx];
      if (!cp) return false;
      stateObj.builtPages.length = idx;
      stateObj.checkpoints.length = idx;
      stateObj.blockIdx = cp.blockIdx;
      stateObj.wordOffset = cp.wordOffset;
      stateObj.curHeader = cp.curHeader;
      setChapterClass(cp.curIsChapter);
      stateObj.hasContent = false;
      stateObj.pagePrepared = false;
      stateObj.done = false;
      if (!measurer.isConnected) overlay.appendChild(measurer);
      return true;
    };

    stateObj.stepPages = (targetPages, timeBudgetMs) => {
      const tStart = performance.now();
      while (stateObj.blockIdx < parsedBlocks.length) {
        if (targetPages > 0 && stateObj.builtPages.length >= targetPages) return;
        if (timeBudgetMs > 0 && stateObj.builtPages.length > 0 && (performance.now() - tStart) >= timeBudgetMs) return;

        const blk = parsedBlocks[stateObj.blockIdx];
        if (blk.kind === 'pagebreak') {
          preparePage();
          const pb = document.createElement('div');
          pb.className = 'bk-pagebreak';
          pb.setAttribute('contenteditable', 'false');
          pb.dataset.blk = String(blk.idx);
          pb.dataset.kind = 'pagebreak';
          pb.innerHTML = '<span>Page Break</span><button type="button" class="bk-pb-del" title="Remove Page Break">✕</button>';
          mBody.appendChild(pb);
          stateObj.hasContent = true;
          stateObj.blockIdx += 1;
          stateObj.wordOffset = 0;
          pushPage();
          continue;
        }
        if (blk.kind === 'h2') {
          const prevBlk = stateObj.blockIdx > 0 ? parsedBlocks[stateObj.blockIdx - 1] : null;
          const keepWithEpigraph = prevBlk && prevBlk.kind === 'epigraph' && stateObj.hasContent && mBody.querySelectorAll('p.ch-epigraph').length === 1;
          if (stateObj.hasContent && !keepWithEpigraph) {
            pushPage();
          }
          stateObj.curHeader = blk.text;
          setChapterClass(true);
        }

        if (blk.kind === 'epigraph' && stateObj.hasContent) {
          pushPage();
          setChapterClass(true);
        }

        preparePage();
        maybeInsertCenterImg();

        if (blk.kind === 'p' || blk.kind === 'speaker') {
          const words = blk.words;
          if (!words.length) {
            stateObj.blockIdx += 1;
            stateObj.wordOffset = 0;
            continue;
          }
          const probe = makeSliceEl(blk, words.length, stateObj.wordOffset);
          mBody.appendChild(probe);
          if (mBody.scrollHeight <= mBody.clientHeight + 1) {
            stateObj.hasContent = true;
            stateObj.blockIdx += 1;
            stateObj.wordOffset = 0;
            maybeInsertCenterImg();
            continue;
          }

          let lo = stateObj.wordOffset + 1;
          let hi = words.length - 1;
          let best = stateObj.wordOffset;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            updateSliceEl(probe, blk, mid, stateObj.wordOffset);
            if (mBody.scrollHeight <= mBody.clientHeight + 1) {
              best = mid;
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }

          if (best === stateObj.wordOffset) {
            probe.remove();
            if (stateObj.hasContent) {
              pushPage();
              continue;
            }
            best = stateObj.wordOffset + 1;
            mBody.appendChild(makeSliceEl(blk, best, stateObj.wordOffset));
          } else {
            updateSliceEl(probe, blk, best, stateObj.wordOffset);
          }

          stateObj.hasContent = true;
          stateObj.wordOffset = best;
          if (stateObj.wordOffset >= words.length) {
            stateObj.blockIdx += 1;
            stateObj.wordOffset = 0;
            maybeInsertCenterImg();
          } else {
            pushPage();
          }
        } else {
          const tmp = document.createElement('div');
          tmp.innerHTML = blk.html;
          const nodes = Array.from(tmp.childNodes);
          for (const n of nodes) mBody.appendChild(n);
          if (mBody.scrollHeight > mBody.clientHeight + 1 && stateObj.hasContent) {
            for (const n of nodes) n.remove();
            pushPage();
            preparePage();
            for (const n of nodes) mBody.appendChild(n);
          }
          stateObj.hasContent = true;
          stateObj.blockIdx += 1;
          stateObj.wordOffset = 0;
          maybeInsertCenterImg();
        }
      }

      if (stateObj.hasContent || !stateObj.builtPages.length || design.images.some(im => im.pageIdx >= stateObj.builtPages.length)) {
        preparePage();
        pushPage();
      }
      stateObj.done = true;
      measurer.remove();
    };

    return stateObj;
  }

  function scheduleBackgroundPagination(gen) {
    if (!paginator || paginator.gen !== gen || paginator.done) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (!paginator || paginator.gen !== gen || paginator.done) return;
      paginator.stepPages(0, 8);
      pages = paginator.builtPages;
      if (paginator.done) {
        const maxSpread = Math.floor(pages.length / 2);
        if (spreadIdx > maxSpread) spreadIdx = maxSpread;
        renderSpread();
      } else {
        updateCounterAndButtons();
        scheduleBackgroundPagination(gen);
      }
    });
  }

  function ensurePagesUpTo(targetCount) {
    if (!paginator || paginator.done || paginator.builtPages.length >= targetCount) return;
    paginator.stepPages(targetCount, 0);
    pages = paginator.builtPages;
  }

  function finishPaginationSync() {
    if (!paginator || paginator.done) return;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    paginator.stepPages(0, 0);
    pages = paginator.builtPages;
    renderSpread();
  }

  function reflowFromPage(fromPageIdx, deferRest = true) {
    if (!paginator || !paginator.rewindToPage(fromPageIdx)) {
      paginateAndRender(deferRest);
      return;
    }
    paginationGen += 1;
    paginator.gen = paginationGen;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    const needed = Math.max(2, spreadIdx * 2 + 2, fromPageIdx + 2);
    paginator.stepPages(needed, 0);
    pages = paginator.builtPages;
    renderSpread();
    if (deferRest && !paginator.done) {
      scheduleBackgroundPagination(paginationGen);
    }
  }

  function paginateAndRender(deferRest = true) {
    applyDesignCssVars();
    paginationGen += 1;
    const gen = paginationGen;
    cleanupPaginator();
    paginator = createPaginator();

    const needed = Math.max(2, spreadIdx * 2 + 2);
    paginator.stepPages(needed, 0);
    pages = paginator.builtPages;

    const maxSpread = Math.floor(pages.length / 2);
    if (paginator.done && spreadIdx > maxSpread) spreadIdx = maxSpread;
    renderSpread();

    if (deferRest && !paginator.done) {
      scheduleBackgroundPagination(gen);
    }
  }

  function bookFooterHtml(numText) {
    return `<div class="bp-foot"><span class="bp-foot-bar"></span><span class="bp-foot-orn"><span class="bp-foot-lines"></span><span class="bp-foot-num">${numText}</span><span class="bp-foot-lines"></span></span><span class="bp-foot-bar"></span></div>`;
  }

  function pageData(pageIdx, isCoverSide = false) {
    const spec = getSpec();
    if (isCoverSide) {
      const words = docText.trim() ? docText.trim().split(/\s+/).length : 0;
      const totalLabel = paginator && !paginator.done ? `${pages.length}+` : `${pages.length}`;
      return {
        isChapter: false,
        html: `
          <div class="bp-head">${escapeHtml(title)}</div>
          <div class="bp-body" style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:12px;">
            <div style="font-size:10px;letter-spacing:2px;color:#8A7E70;margin-bottom:14px;">MALAYALAM MANUSCRIPT · ${escapeHtml(spec.code)}</div>
            <div style="font-size:1.5em;font-weight:700;color:#1D1916;margin-bottom:10px;line-height:1.4;">${escapeHtml(title)}</div>
            <div style="width:48px;height:2px;background:#C5B7A2;margin:12px auto;"></div>
            <div style="font-size:11px;color:#6E6458;">${totalLabel} pages · ${words.toLocaleString()} words</div>
          </div>
          <div class="bp-foot"></div>`,
      };
    }
    if (pageIdx < 0 || pageIdx >= pages.length) {
      return {
        isChapter: true,
        html: `<div class="bp-head"></div><div class="bp-body"></div><div class="bp-foot"></div>`,
      };
    }
    const p = pages[pageIdx];
    return {
      isChapter: !!p.isChapter,
      html: `
        <div class="bp-head">${escapeHtml(p.header || title)}</div>
        <div class="bp-body" style="font-size:${spec.fontPt}pt;line-height:${spec.lineHeight};">${p.html}</div>
        ${bookFooterHtml(pageIdx + 1)}`,
    };
  }

  function updateCounterAndButtons() {
    const leftIdx = spreadIdx * 2 - 1;
    const rightIdx = spreadIdx * 2;
    const isStillPaginating = paginator && !paginator.done;
    const totalStr = isStillPaginating ? `${pages.length}+` : `${pages.length}`;
    const maxSpread = Math.floor(pages.length / 2);

    prevBtn.disabled = spreadIdx <= 0;
    nextBtn.disabled = !isStillPaginating && spreadIdx >= maxSpread;

    if (spreadIdx === 0) {
      counterEl.textContent = `Page 1 of ${totalStr}`;
    } else {
      const pL = leftIdx + 1;
      const pR = rightIdx < pages.length ? `–${rightIdx + 1}` : '';
      counterEl.textContent = `Pages ${pL}${pR} of ${totalStr}`;
    }
  }

  function applyEditableStateToSpread() {
    const leftBody = leftEl.querySelector('.bp-body');
    const rightBody = rightEl.querySelector('.bp-body');
    const leftEditable = designerMode && spreadIdx > 0 && parseInt(leftEl.dataset.pageIdx || '-1', 10) >= 0;
    const rightEditable = designerMode && parseInt(rightEl.dataset.pageIdx || '-1', 10) >= 0 && parseInt(rightEl.dataset.pageIdx || '-1', 10) < pages.length;
    if (leftBody) {
      leftBody.setAttribute('contenteditable', leftEditable ? 'true' : 'false');
      leftBody.setAttribute('spellcheck', 'false');
      leftBody.setAttribute('lang', 'ml');
    }
    if (rightBody) {
      rightBody.setAttribute('contenteditable', rightEditable ? 'true' : 'false');
      rightBody.setAttribute('spellcheck', 'false');
      rightBody.setAttribute('lang', 'ml');
    }
  }

  function renderSpread() {
    const leftIdx = spreadIdx * 2 - 1;
    const rightIdx = spreadIdx * 2;
    const leftData = pageData(leftIdx, spreadIdx === 0);
    const rightData = pageData(rightIdx, false);

    leftEl.dataset.pageIdx = spreadIdx === 0 ? '-1' : String(leftIdx);
    rightEl.dataset.pageIdx = String(rightIdx);

    leftEl.classList.toggle('is-chapter', leftData.isChapter);
    leftEl.innerHTML = leftData.html;
    rightEl.classList.toggle('is-chapter', rightData.isChapter);
    rightEl.innerHTML = rightData.html;

    applyEditableStateToSpread();
    updateCounterAndButtons();
    if (designerMode) syncDesignHud();
  }

  // ---------- Designer Mode HUD, Smart Snap & Direct Manipulation ----------
  function getSpreadMetrics() {
    const spreadRect = spreadEl.getBoundingClientRect();
    const scale = spreadRect.width / (spreadEl.offsetWidth || 1);
    return { spreadRect, scale };
  }

  function getActiveTargetPage() {
    const leftIdx = spreadIdx * 2 - 1;
    const rightIdx = spreadIdx * 2;
    if (activePageSide === 'left' && spreadIdx > 0 && leftIdx >= 0 && leftIdx < pages.length) {
      return { pageEl: leftEl, pageIdx: leftIdx, side: 'left' };
    }
    if (rightIdx >= 0 && rightIdx < pages.length) {
      return { pageEl: rightEl, pageIdx: rightIdx, side: 'right' };
    }
    if (leftIdx >= 0 && leftIdx < pages.length) {
      return { pageEl: leftEl, pageIdx: leftIdx, side: 'left' };
    }
    return { pageEl: rightEl, pageIdx: 0, side: 'right' };
  }

  function findImgObj(id) {
    return design.images.find(im => im.id === id) || null;
  }

  function snapValue(raw, targets, threshold = 8) {
    let best = null;
    for (const t of targets) {
      const dist = Math.abs(raw - t.val);
      if (dist <= threshold && (!best || dist < best.dist)) {
        best = { ...t, dist };
      }
    }
    return best;
  }

  function buildSnapLineEl(line) {
    const el = document.createElement('div');
    el.className = `bk-snap-line ${line.axis}`;
    if (line.axis === 'v') {
      el.style.left = `${line.pos}px`;
    } else {
      el.style.top = `${line.pos}px`;
    }
    hudEl.appendChild(el);
    if (line.label) {
      const tag = document.createElement('div');
      tag.className = 'bk-snap-tag';
      tag.textContent = line.label;
      if (line.axis === 'v') {
        tag.style.left = `${line.pos + 6}px`;
        tag.style.top = `${line.tagY ?? 10}px`;
      } else {
        tag.style.left = `${line.tagX ?? 10}px`;
        tag.style.top = `${Math.max(4, line.pos - 22)}px`;
      }
      hudEl.appendChild(tag);
    }
  }

  function clampToolbarPos(tb, leftPx, topPx, spreadW, spreadH) {
    const r = tb.getBoundingClientRect();
    const { scale } = getSpreadMetrics();
    const w = r.width / scale;
    const h = r.height / scale;
    const x = Math.max(6, Math.min(leftPx - w / 2, spreadW - w - 6));
    const y = topPx - h - 8 >= 4 ? topPx - h - 8 : topPx + 8;
    tb.style.left = `${x}px`;
    tb.style.top = `${Math.min(y, spreadH - h - 4)}px`;
  }

  function syncDesignHud() {
    if (!designerMode) {
      hudEl.style.display = 'none';
      hudEl.innerHTML = '';
      return;
    }
    hudEl.style.display = 'block';
    hudEl.innerHTML = '';

    const { spreadRect, scale } = getSpreadMetrics();
    if (!scale || !spreadRect.width) return;
    const spreadW = spreadEl.offsetWidth;
    const spreadH = spreadEl.offsetHeight;
    const toX = (cX) => (cX - spreadRect.left) / scale;
    const toY = (cY) => (cY - spreadRect.top) / scale;

    const visibleSides = [];
    const leftIdx = spreadIdx * 2 - 1;
    const rightIdx = spreadIdx * 2;
    if (spreadIdx > 0 && leftIdx >= 0 && leftIdx < pages.length) {
      visibleSides.push({ pageEl: leftEl, pageIdx: leftIdx, side: 'left' });
    }
    if (rightIdx >= 0 && rightIdx < pages.length) {
      visibleSides.push({ pageEl: rightEl, pageIdx: rightIdx, side: 'right' });
    }

    const activeSide = getActiveTargetPage().side;

    // 1. Margin guide boxes + 4 draggable margin edges
    for (const vp of visibleSides) {
      const pRect = vp.pageEl.getBoundingClientRect();
      const cs = getComputedStyle(vp.pageEl);
      const pTop = parseFloat(cs.paddingTop) || 0;
      const pRight = parseFloat(cs.paddingRight) || 0;
      const pBot = parseFloat(cs.paddingBottom) || 0;
      const pLeft = parseFloat(cs.paddingLeft) || 0;

      const mx = toX(pRect.left) + pLeft;
      const my = toY(pRect.top) + pTop;
      const mw = (pRect.width / scale) - pLeft - pRight;
      const mh = (pRect.height / scale) - pTop - pBot;

      const box = document.createElement('div');
      box.className = `bk-margin-box${vp.side === activeSide ? ' active-page' : ''}`;
      box.style.cssText = `left:${mx}px;top:${my}px;width:${mw}px;height:${mh}px;`;

      for (const edge of ['top', 'bottom', 'left', 'right']) {
        const edgeEl = document.createElement('div');
        edgeEl.className = `bk-m-edge ${edge}`;
        edgeEl.title = `Drag to adjust ${edge} margin (snaps to book presets)`;
        const knob = document.createElement('span');
        knob.className = 'bk-m-knob';
        edgeEl.appendChild(knob);
        edgeEl.addEventListener('pointerdown', (e) => beginMarginDrag(e, edge, vp.side));
        box.appendChild(edgeEl);
      }
      hudEl.appendChild(box);
    }

    // 2. Selection highlights & contextual smart toolbars
    if (sel) {
      const targetVp = visibleSides.find(v => v.pageIdx === sel.pageIdx);
      if (targetVp) {
        const bodyEl = targetVp.pageEl.querySelector('.bp-body');
        if (sel.type === 'img') {
          const figEl = targetVp.pageEl.querySelector(`figure.bk-fig[data-img-id="${sel.id}"]`);
          const im = findImgObj(sel.id);
          if (figEl && im && !captionEditing) {
            const r = figEl.getBoundingClientRect();
            const sx = toX(r.left);
            const sy = toY(r.top);
            const sw = r.width / scale;
            const sh = r.height / scale;

            const selBox = document.createElement('div');
            selBox.className = 'bk-sel-box';
            selBox.style.cssText = `left:${sx}px;top:${sy}px;width:${sw}px;height:${sh}px;`;
            for (const c of ['nw', 'ne', 'sw', 'se']) {
              const h = document.createElement('div');
              h.className = `bk-resize-h ${c}`;
              h.addEventListener('pointerdown', (e) => beginImgResize(e, im, c, targetVp.pageEl));
              selBox.appendChild(h);
            }
            hudEl.appendChild(selBox);

            const tb = document.createElement('div');
            tb.className = 'bk-float-toolbar';
            tb.innerHTML = `
              <button data-w="left" class="${im.wrap === 'left' ? 'active' : ''}" title="Wrap text on right">◧ Left</button>
              <button data-w="center" class="${im.wrap === 'center' ? 'active' : ''}" title="Center between paragraphs">▣ Center</button>
              <button data-w="right" class="${(im.wrap || 'right') === 'right' ? 'active' : ''}" title="Wrap text on left">◨ Right</button>
              <span class="sep"></span>
              <button data-act="cap" title="Add or edit image caption">💬 Caption</button>
              <button data-act="border" class="${im.border ? 'active' : ''}" title="Toggle print frame">▭ Frame</button>
              <button data-act="del" class="danger" title="Remove image (Delete)">🗑</button>`;
            hudEl.appendChild(tb);
            clampToolbarPos(tb, sx + sw / 2, sy, spreadW, spreadH);

            tb.querySelectorAll('[data-w]').forEach(btn => {
              btn.onclick = (e) => {
                e.stopPropagation();
                pushUndo();
                im.wrap = btn.dataset.w;
                reflowFromPage(im.pageIdx);
                scheduleSaveDesign();
              };
            });
            tb.querySelector('[data-act="border"]').onclick = (e) => {
              e.stopPropagation();
              pushUndo();
              im.border = !im.border;
              reflowFromPage(im.pageIdx);
              scheduleSaveDesign();
            };
            tb.querySelector('[data-act="del"]').onclick = (e) => {
              e.stopPropagation();
              deleteSelectedImage();
            };
            tb.querySelector('[data-act="cap"]').onclick = (e) => {
              e.stopPropagation();
              captionEditing = true;
              tb.innerHTML = `<input id="bd-cap-inp" type="text" value="${escapeHtml(im.caption || '')}" placeholder="Image caption…" style="background:#261E38;color:#fff;border:1px solid #A78BFA;border-radius:6px;padding:2px 8px;font-size:11px;width:180px;"> <button id="bd-cap-ok" class="active">✓</button> <button id="bd-cap-no">✕</button>`;
              const inp = tb.querySelector('#bd-cap-inp');
              inp.focus();
              inp.select();
              const commitCap = (save) => {
                captionEditing = false;
                if (save) {
                  pushUndo();
                  im.caption = inp.value.trim();
                  reflowFromPage(im.pageIdx);
                  scheduleSaveDesign();
                } else {
                  syncDesignHud();
                }
              };
              tb.querySelector('#bd-cap-ok').onclick = (ev) => { ev.stopPropagation(); commitCap(true); };
              tb.querySelector('#bd-cap-no').onclick = (ev) => { ev.stopPropagation(); commitCap(false); };
              inp.onkeydown = (ev) => {
                ev.stopPropagation();
                if (ev.key === 'Enter') commitCap(true);
                else if (ev.key === 'Escape') commitCap(false);
              };
            };
          }
        } else if (sel.type === 'title') {
          const h2 = bodyEl?.querySelector('h2');
          if (h2) {
            const hr = h2.getBoundingClientRect();
            const hx = toX(hr.left);
            const hy = toY(hr.top);
            const hw = hr.width / scale;
            const hh = hr.height / scale;

            const selBox = document.createElement('div');
            selBox.className = 'bk-sel-box kind-block';
            selBox.style.cssText = `left:${hx - 4}px;top:${hy - 3}px;width:${hw + 8}px;height:${hh + 6}px;`;
            hudEl.appendChild(selBox);

            // Draggable Title -> Paragraph Gap Zone
            let nextP = h2.nextElementSibling;
            while (nextP && nextP.tagName !== 'P') nextP = nextP.nextElementSibling;
            if (nextP) {
              const pr = nextP.getBoundingClientRect();
              const gapTop = hy + hh;
              const gapH = Math.max(10, toY(pr.top) - gapTop);
              const gz = document.createElement('div');
              gz.className = 'bk-gap-zone';
              gz.style.cssText = `left:${hx}px;top:${gapTop}px;width:${hw}px;height:${gapH}px;`;
              gz.innerHTML = `<span class="bk-gap-pill">↕ Title Gap: ${Math.round(design.titleGapPt)}pt</span>`;
              gz.addEventListener('pointerdown', (e) => beginTitleGapDrag(e));
              hudEl.appendChild(gz);
            }

            const tb = document.createElement('div');
            tb.className = 'bk-float-toolbar';
            tb.innerHTML = `
              <button data-ta="left" class="${design.titleAlign === 'left' ? 'active' : ''}">◧ Left</button>
              <button data-ta="center" class="${design.titleAlign === 'center' ? 'active' : ''}">☰ Center</button>
              <button data-ta="right" class="${design.titleAlign === 'right' ? 'active' : ''}">◨ Right</button>
              <span class="sep"></span>
              <button id="bd-tog-badge" class="${design.showBadge ? 'active' : ''}" title="Show/hide chapter number box">№ Badge</button>
              <button id="bd-tog-head" class="${design.showHeader ? 'active' : ''}" title="Show/hide top running headers">Header</button>`;
            hudEl.appendChild(tb);
            clampToolbarPos(tb, hx + hw / 2, hy, spreadW, spreadH);

            tb.querySelectorAll('[data-ta]').forEach(btn => {
              btn.onclick = (e) => {
                e.stopPropagation();
                pushUndo();
                design.titleAlign = btn.dataset.ta;
                paginateAndRender();
                scheduleSaveDesign();
              };
            });
            tb.querySelector('#bd-tog-badge').onclick = (e) => {
              e.stopPropagation();
              pushUndo();
              design.showBadge = !design.showBadge;
              paginateAndRender();
              scheduleSaveDesign();
            };
            tb.querySelector('#bd-tog-head').onclick = (e) => {
              e.stopPropagation();
              pushUndo();
              design.showHeader = !design.showHeader;
              applyDesignCssVars();
              syncDesignHud();
              scheduleSaveDesign();
            };
          }
        }
      }
    }

    // 3. Smart magnetic snap guidelines
    for (const line of activeSnapLines) {
      buildSnapLineEl(line);
    }
  }

  function deleteSelectedImage() {
    if (!sel || sel.type !== 'img') return;
    const im = findImgObj(sel.id);
    if (!im) return;
    pushUndo();
    const pIdx = im.pageIdx;
    design.images = design.images.filter(x => x.id !== im.id);
    sel = null;
    reflowFromPage(pIdx);
    scheduleSaveDesign();
  }

  function beginMarginDrag(ev, edge, side) {
    ev.preventDefault();
    ev.stopPropagation();
    pushUndo();
    const startX = ev.clientX;
    const startY = ev.clientY;
    const { scale } = getSpreadMetrics();
    const spec = getSpec();
    const startMg = { top: spec.padTopMm, side: spec.padSideMm, bot: spec.padBotMm };
    const snapMmTargets = [
      { val: 11, label: 'Tight 11mm' },
      { val: 15, label: 'Sample 15mm' },
      { val: 17, label: 'Book 17mm' },
      { val: 20, label: 'Wide 20mm' },
    ];
    if (edge === 'bottom') snapMmTargets[1] = { val: 14, label: 'Sample 14mm' };

    const onMove = (e) => {
      const dxMm = (e.clientX - startX) / (scale * MM_TO_PX);
      const dyMm = (e.clientY - startY) / (scale * MM_TO_PX);
      let rawMm;
      if (edge === 'top') rawMm = startMg.top + dyMm;
      else if (edge === 'bottom') rawMm = startMg.bot - dyMm;
      else if (edge === 'left') rawMm = startMg.side + (side === 'left' ? dxMm : dxMm);
      else rawMm = startMg.side - dxMm;

      rawMm = Math.max(8, Math.min(28, rawMm));
      const snap = snapValue(rawMm, snapMmTargets, 1.3);
      const valMm = Math.round((snap ? snap.val : rawMm) * 2) / 2;

      const cur = { ...(design.customMargins || startMg) };
      if (edge === 'top') cur.top = valMm;
      else if (edge === 'bottom') cur.bot = valMm;
      else cur.side = valMm;
      design.customMargins = cur;

      const pageEl = side === 'left' ? leftEl : rightEl;
      const { spreadRect, scale: sc } = getSpreadMetrics();
      const pr = pageEl.getBoundingClientRect();
      if (edge === 'top' || edge === 'bottom') {
        const yPos = edge === 'top' ? (pr.top - spreadRect.top) / sc + valMm * MM_TO_PX : (pr.bottom - spreadRect.top) / sc - valMm * MM_TO_PX;
        activeSnapLines = [{ axis: 'h', pos: yPos, label: snap ? snap.label : `${valMm}mm`, tagX: (pr.left - spreadRect.left) / sc + 16 }];
      } else {
        const xPos = edge === 'left' ? (pr.left - spreadRect.left) / sc + valMm * MM_TO_PX : (pr.right - spreadRect.left) / sc - valMm * MM_TO_PX;
        activeSnapLines = [{ axis: 'v', pos: xPos, label: snap ? snap.label : `${valMm}mm`, tagY: (pr.top - spreadRect.top) / sc + 18 }];
      }
      syncToolbarFromCfg();
      paginateAndRender(false);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      activeSnapLines = [];
      paginateAndRender(true);
      scheduleSaveDesign();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function beginTitleGapDrag(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    pushUndo();
    const startY = ev.clientY;
    const { scale } = getSpreadMetrics();
    const startGap = design.titleGapPt;
    const gapSnaps = [
      { val: 8, label: 'Tight 8pt' },
      { val: 16, label: 'Sample 16pt' },
      { val: 24, label: 'Airy 24pt' },
      { val: 32, label: 'Drop 32pt' },
    ];
    const onMove = (e) => {
      const dyPt = ((e.clientY - startY) / scale) * 0.75;
      const raw = Math.max(4, Math.min(44, startGap + dyPt));
      const snap = snapValue(raw, gapSnaps, 2.2);
      design.titleGapPt = Math.round((snap ? snap.val : raw) * 2) / 2;
      activeSnapLines = [];
      paginateAndRender(false);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      paginateAndRender(true);
      scheduleSaveDesign();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function beginImgMove(ev, im, pageEl) {
    ev.preventDefault();
    ev.stopPropagation();
    const origPageIdx = im.pageIdx;
    const startClientX = ev.clientX;
    const startClientY = ev.clientY;
    const figEl = pageEl.querySelector(`figure.bk-fig[data-img-id="${im.id}"]`);
    const bodyEl = pageEl.querySelector('.bp-body');
    if (!figEl || !bodyEl) return;

    const { scale } = getSpreadMetrics();
    const figR = figEl.getBoundingClientRect();
    const bodyR = bodyEl.getBoundingClientRect();
    const startX = (figR.left - bodyR.left) / scale;
    const startY = (figR.top - bodyR.top) / scale;
    const figW = figR.width / scale;
    const figH = figR.height / scale;

    let undoSaved = false;
    let lowestTouchedPage = origPageIdx;

    const onMove = (e) => {
      const movedPx = Math.hypot(e.clientX - startClientX, e.clientY - startClientY);
      if (movedPx < 4) return;
      if (!undoSaved) { pushUndo(); undoSaved = true; }

      const { spreadRect, scale: sc } = getSpreadMetrics();
      // Detect if user dragged across spine to the opposite page in spread
      const spreadMidX = spreadRect.left + spreadRect.width / 2;
      let targetPageEl = pageEl;
      let targetPageIdx = im.pageIdx;
      const leftIdx = spreadIdx * 2 - 1;
      const rightIdx = spreadIdx * 2;
      if (spreadIdx > 0 && leftIdx >= 0 && leftIdx < pages.length && e.clientX < spreadMidX) {
        targetPageEl = leftEl;
        targetPageIdx = leftIdx;
        activePageSide = 'left';
      } else if (rightIdx >= 0 && rightIdx < pages.length) {
        targetPageEl = rightEl;
        targetPageIdx = rightIdx;
        activePageSide = 'right';
      }

      const tbEl = targetPageEl.querySelector('.bp-body');
      if (!tbEl) return;
      const tbR = tbEl.getBoundingClientRect();
      const bw = tbR.width / sc;
      const bh = tbR.height / sc;
      const bx = (tbR.left - spreadRect.left) / sc;
      const by = (tbR.top - spreadRect.top) / sc;

      const rawX = targetPageEl === pageEl
        ? startX + (e.clientX - startClientX) / sc
        : (e.clientX - tbR.left) / sc - figW / 2;
      const rawY = targetPageEl === pageEl
        ? startY + (e.clientY - startClientY) / sc
        : (e.clientY - tbR.top) / sc - figH / 2;

      const cx = Math.max(0, Math.min(rawX, bw - figW));
      const cy = Math.max(0, Math.min(rawY, Math.max(0, bh - Math.min(figH, bh * 0.7))));

      // Smart Horizontal Snap Targets
      const xSnaps = [
        { val: 0, wrap: 'left', lineX: bx, label: 'Left Margin · Wrap' },
        { val: (bw - figW) / 2, wrap: 'center', lineX: bx + bw / 2, label: 'Page Center · Block' },
        { val: bw - figW, wrap: 'right', lineX: bx + bw, label: 'Right Margin · Wrap' },
      ];
      const sx = snapValue(cx, xSnaps, Math.max(12, bw * 0.08));

      // Smart Vertical Snap Targets (Margins, Midpoint, + Visible Paragraph Tops!)
      const ySnaps = [
        { val: 0, lineY: by, label: 'Top Margin' },
        { val: (bh - figH) / 2, lineY: by + bh / 2, label: 'Middle Page' },
        { val: Math.max(0, bh - figH), lineY: by + bh, label: 'Bottom Margin' },
      ];
      for (const node of tbEl.querySelectorAll('p, h2')) {
        const nr = node.getBoundingClientRect();
        const ny = (nr.top - tbR.top) / sc;
        if (ny > 6 && ny < bh - 20) {
          ySnaps.push({ val: ny, lineY: by + ny, label: node.tagName === 'H2' ? 'Title Top' : 'Align Text Top' });
        }
      }
      const sy = snapValue(cy, ySnaps, 9);

      const finalY = sy ? sy.val : cy;
      let nextWrap = im.wrap || 'right';
      if (sx) {
        nextWrap = sx.wrap;
      } else {
        const midX = cx + figW / 2;
        if (Math.abs(midX - bw / 2) < bw * 0.08) nextWrap = 'center';
        else nextWrap = midX < bw / 2 ? 'left' : 'right';
      }

      activeSnapLines = [];
      if (sx) activeSnapLines.push({ axis: 'v', pos: sx.lineX, label: sx.label, tagY: by + 12 });
      else if (nextWrap !== 'center') {
        activeSnapLines.push({ axis: 'v', pos: nextWrap === 'left' ? bx : bx + bw, label: nextWrap === 'left' ? 'Wrap Left' : 'Wrap Right', tagY: by + 12 });
      }
      if (sy) activeSnapLines.push({ axis: 'h', pos: sy.lineY, label: sy.label, tagX: bx + 12 });

      lowestTouchedPage = Math.min(lowestTouchedPage, targetPageIdx);
      im.pageIdx = targetPageIdx;
      im.wrap = nextWrap;
      im.yPct = Math.max(0, Math.min(0.92, finalY / Math.max(1, bh)));
      sel = { type: 'img', id: im.id, pageIdx: im.pageIdx };

      reflowFromPage(lowestTouchedPage, false);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      activeSnapLines = [];
      if (undoSaved) {
        reflowFromPage(lowestTouchedPage, true);
        scheduleSaveDesign();
      } else {
        syncDesignHud();
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function beginImgResize(ev, im, corner, pageEl) {
    ev.preventDefault();
    ev.stopPropagation();
    pushUndo();
    const bodyEl = pageEl.querySelector('.bp-body');
    if (!bodyEl) return;
    const { scale } = getSpreadMetrics();
    const br = bodyEl.getBoundingClientRect();
    const bw = br.width / scale;
    const startX = ev.clientX;
    const startWPct = im.wPct || 0.44;
    const signX = corner.includes('w') ? -1 : 1;

    const wSnaps = [
      { val: 0.33, label: '1/3 Col' },
      { val: 0.44, label: 'Standard Wrap' },
      { val: 0.5, label: 'Half Width' },
      { val: 0.66, label: '2/3 Width' },
      { val: 1.0, label: 'Full Width' },
    ];

    const onMove = (e) => {
      const dxPx = ((e.clientX - startX) / scale) * signX;
      const rawPct = Math.max(0.18, Math.min(1.0, startWPct + dxPx / Math.max(1, bw)));
      const sw = snapValue(rawPct, wSnaps, 0.035);
      im.wPct = sw ? sw.val : Math.round(rawPct * 100) / 100;
      if (im.wPct >= 0.76) im.wrap = 'center';

      const { spreadRect, scale: sc } = getSpreadMetrics();
      const bRect = bodyEl.getBoundingClientRect();
      const figEl = pageEl.querySelector(`figure.bk-fig[data-img-id="${im.id}"]`);
      activeSnapLines = [];
      if (sw && figEl) {
        const fRect = figEl.getBoundingClientRect();
        activeSnapLines.push({
          axis: 'v',
          pos: (fRect.right - spreadRect.left) / sc,
          label: `${sw.label} (${Math.round(im.wPct * 100)}%)`,
          tagY: (bRect.top - spreadRect.top) / sc + 10,
        });
      }
      reflowFromPage(im.pageIdx, false);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      activeSnapLines = [];
      reflowFromPage(im.pageIdx, true);
      scheduleSaveDesign();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function addImageToActivePage(assetRes, dropClientX = null, dropClientY = null) {
    if (!assetRes || !assetRes.ok || !assetRes.fileUrl) return;
    if (!designerMode) toggleDesignerMode(true);

    let target = getActiveTargetPage();
    if (dropClientX !== null) {
      const { spreadRect } = getSpreadMetrics();
      const leftIdx = spreadIdx * 2 - 1;
      const rightIdx = spreadIdx * 2;
      if (spreadIdx > 0 && leftIdx >= 0 && leftIdx < pages.length && dropClientX < spreadRect.left + spreadRect.width / 2) {
        target = { pageEl: leftEl, pageIdx: leftIdx, side: 'left' };
      } else if (rightIdx >= 0 && rightIdx < pages.length) {
        target = { pageEl: rightEl, pageIdx: rightIdx, side: 'right' };
      }
      activePageSide = target.side;
    }

    const probeImg = new Image();
    probeImg.onload = () => {
      const aspect = probeImg.naturalWidth && probeImg.naturalHeight
        ? probeImg.naturalWidth / probeImg.naturalHeight
        : 1.333;

      let yPct = 0.08;
      let wrap = 'right';
      const bodyEl = target.pageEl.querySelector('.bp-body');
      if (dropClientX !== null && bodyEl) {
        const br = bodyEl.getBoundingClientRect();
        const rx = (dropClientX - br.left) / Math.max(1, br.width);
        const ry = (dropClientY - br.top) / Math.max(1, br.height);
        yPct = Math.max(0, Math.min(0.75, ry));
        if (Math.abs(rx - 0.5) < 0.12) wrap = 'center';
        else wrap = rx < 0.5 ? 'left' : 'right';
      }

      pushUndo();
      const newImg = {
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        pageIdx: target.pageIdx,
        fileUrl: assetRes.fileUrl,
        assetPath: assetRes.assetPath || '',
        yPct,
        wPct: wrap === 'center' ? 0.65 : 0.44,
        aspect,
        wrap,
        caption: '',
        border: false,
      };
      design.images.push(newImg);
      sel = { type: 'img', id: newImg.id, pageIdx: newImg.pageIdx };
      reflowFromPage(newImg.pageIdx);
      scheduleSaveDesign();
      toast('Image placed with smart text wrap ✓', 'green');
    };
    probeImg.src = assetRes.fileUrl;
  }

  // ---------- Live On-Page Text Editor, Formatting, Manglish & Mic ----------
  function captureEditingSnapshot(bodyEl) {
    if (!bodyEl) return null;
    if (editingSnap && editingSnap.bodyEl === bodyEl) return editingSnap;
    const pageEl = bodyEl.closest('.book-page');
    const pageIdx = parseInt(pageEl?.dataset?.pageIdx || '-1', 10);
    if (pageIdx < 0) return null;

    const tagged = Array.from(bodyEl.querySelectorAll('[data-blk]'));
    if (!tagged.length) {
      editingSnap = {
        bodyEl,
        pageIdx,
        beforeLines: parsedBlocks.map(b => b.rawLine),
        afterLines: [],
        firstPrefixSpeaker: null,
        firstPrefixMd: '',
        lastSuffixMd: '',
      };
      return editingSnap;
    }

    const firstEl = tagged[0];
    const lastEl = tagged[tagged.length - 1];
    const firstBlkIdx = parseInt(firstEl.dataset.blk, 10);
    const firstWStart = parseInt(firstEl.dataset.wstart || '0', 10);
    const lastBlkIdx = parseInt(lastEl.dataset.blk, 10);
    const lastWEnd = lastEl.dataset.wend !== undefined ? parseInt(lastEl.dataset.wend, 10) : null;

    const beforeLines = parsedBlocks.slice(0, firstBlkIdx).map(b => b.rawLine);
    const afterLines = parsedBlocks.slice(lastBlkIdx + 1).map(b => b.rawLine);

    let firstPrefixSpeaker = null;
    let firstPrefixMd = '';
    const firstBlk = parsedBlocks[firstBlkIdx];
    if (firstBlk && firstWStart > 0 && Array.isArray(firstBlk.words)) {
      firstPrefixMd = firstBlk.hasFmt
        ? wordUnitsToMd(firstBlk.words.slice(0, firstWStart))
        : firstBlk.words.slice(0, firstWStart).join(' ');
      if (firstBlk.kind === 'speaker') firstPrefixSpeaker = firstBlk.speaker;
    }

    let lastSuffixMd = '';
    const lastBlk = parsedBlocks[lastBlkIdx];
    if (lastBlk && lastWEnd !== null && Array.isArray(lastBlk.words) && lastWEnd < lastBlk.words.length) {
      lastSuffixMd = lastBlk.hasFmt
        ? wordUnitsToMd(lastBlk.words.slice(lastWEnd))
        : lastBlk.words.slice(lastWEnd).join(' ');
    }

    editingSnap = {
      bodyEl,
      pageIdx,
      beforeLines,
      afterLines,
      firstPrefixSpeaker,
      firstPrefixMd,
      lastSuffixMd,
    };
    return editingSnap;
  }

  function serializeInlineNode(node, ctx = { b: false, i: false, u: false }) {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) {
      let s = node.textContent.replace(/\u00A0/g, ' ');
      if (!s) return '';
      if (!s.trim()) return s;
      if (ctx.u) s = `<u>${s}</u>`;
      if (ctx.b && ctx.i) s = `***${s}***`;
      else if (ctx.b) s = `**${s}**`;
      else if (ctx.i) s = `*${s}*`;
      return s;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    if (node.matches('figure.bk-fig, .bk-fsp, .ch-badge-wrap')) return '';
    if (node.classList?.contains('sp')) return '';
    if (node.tagName === 'BR') return '\n';

    const tag = node.tagName;
    const st = node.style || {};
    const next = {
      b: ctx.b || tag === 'STRONG' || tag === 'B' || st.fontWeight === 'bold' || Number(st.fontWeight) >= 600,
      i: ctx.i || tag === 'EM' || tag === 'I' || st.fontStyle === 'italic',
      u: ctx.u || tag === 'U' || (st.textDecoration || '').includes('underline') || (st.textDecorationLine || '').includes('underline'),
    };
    let out = '';
    for (const ch of node.childNodes) out += serializeInlineNode(ch, next);
    return out;
  }

  function serializeBlockElement(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return [];
    if (el.matches('figure.bk-fig, .bk-fsp, .ch-badge-wrap')) return [];
    if (el.classList.contains('bk-pagebreak') || el.dataset.kind === 'pagebreak') return ['---'];

    const tag = el.tagName;
    if (tag === 'H1' || tag === 'H2' || tag === 'H3') {
      const txt = serializeInlineNode(el, { b: false, i: false, u: false }).trim();
      if (!txt) return [];
      const bIdx = parseInt(el.dataset.blk || '-1', 10);
      const oldBlk = bIdx >= 0 ? parsedBlocks[bIdx] : null;
      const prefix = oldBlk?.chPrefixMatch && !/^\d+[\s.:)]/.test(txt) ? `${oldBlk.chPrefixMatch}. ` : '';
      return [`# ${prefix}${txt}`];
    }

    if (el.classList.contains('ch-epigraph') || tag === 'BLOCKQUOTE') {
      const txt = serializeInlineNode(el, { b: false, i: false, u: false }).trim();
      return txt ? [`> ${txt}`] : [];
    }

    if (el.classList.contains('book-sub')) {
      const txt = el.textContent.trim();
      return txt ? [`<u>${txt}</u>`] : [];
    }

    if (tag === 'UL' || tag === 'OL') {
      return Array.from(el.children)
        .map(li => `• ${serializeInlineNode(li).trim()}`)
        .filter(x => x.length > 2);
    }

    const spEl = el.querySelector(':scope > span.sp');
    let spPrefix = '';
    if (spEl) {
      const spName = spEl.textContent.replace(/:$/, '').trim();
      if (spName) spPrefix = `**${spName}:** `;
    }
    const al = el.dataset?.align || (el.classList.contains('al-center') ? 'center' : el.classList.contains('al-left') ? 'left' : el.classList.contains('al-right') ? 'right' : el.classList.contains('al-justify') ? 'justify' : '');
    const raw = serializeInlineNode(el, { b: false, i: false, u: false });
    const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) return [];
    if (spPrefix) lines[0] = `${spPrefix}${lines[0]}`;
    if (al) lines[0] = `[align:${al}] ${lines[0]}`;
    return lines;
  }

  function serializeBodyToLines(bodyEl) {
    const out = [];
    for (const ch of bodyEl.childNodes) {
      if (ch.nodeType === Node.TEXT_NODE) {
        const t = ch.textContent.trim();
        if (t) out.push(t);
      } else if (ch.nodeType === Node.ELEMENT_NODE) {
        out.push(...serializeBlockElement(ch));
      }
    }
    return out;
  }

  function collapseAdjMd(str) {
    return str
      .replace(/\*\*\*\s+\*\*\*/g, ' ')
      .replace(/\*\*\*\*\*/g, '')
      .replace(/\*\*\*\*/g, '')
      .replace(/<\/u>(\s*)<u>/g, '$1');
  }

  function syncLivePageEdit(bodyEl) {
    if (!bodyEl) return;
    const snap = captureEditingSnapshot(bodyEl);
    if (!snap) return;

    const lines = serializeBodyToLines(bodyEl);
    if (snap.firstPrefixMd) {
      const head = snap.firstPrefixSpeaker ? `**${snap.firstPrefixSpeaker}:** ${snap.firstPrefixMd}` : snap.firstPrefixMd;
      if (lines.length && !lines[0].startsWith('# ') && lines[0] !== '---') {
        lines[0] = collapseAdjMd(`${head} ${lines[0]}`);
      } else {
        lines.unshift(head);
      }
    }

    if (snap.lastSuffixMd && lines.length && !lines[lines.length - 1].startsWith('# ') && lines[lines.length - 1] !== '---') {
      lines[lines.length - 1] = collapseAdjMd(`${lines[lines.length - 1]} ${snap.lastSuffixMd}`);
    } else if (snap.lastSuffixMd) {
      lines.push(snap.lastSuffixMd);
    }

    const combined = [...snap.beforeLines, ...lines, ...snap.afterLines].filter(Boolean).join('\n\n');
    if (combined !== docText) {
      docText = combined;
      syncTextToParent(false);
    }

    const overflowed = bodyEl.scrollHeight > bodyEl.clientHeight + 4;
    bodyEl.classList.toggle('is-overflowing', overflowed);
    if (overflowed) needsReflow = true;
    if (reflowBtn) {
      reflowBtn.style.display = needsReflow ? 'inline-flex' : 'none';
      reflowBtn.classList.toggle('warn', needsReflow);
    }
  }

  function commitAndReflowNow(preservePageSide = false) {
    if (activeBodyEl && editingSnap && editingSnap.bodyEl === activeBodyEl) {
      syncLivePageEdit(activeBodyEl);
      parsedBlocks = parseBlocks(docText);
      const fromPage = Math.max(0, editingSnap.pageIdx);
      editingSnap = null;
      needsReflow = false;
      if (reflowBtn) reflowBtn.style.display = 'none';
      if (paginator) {
        reflowFromPage(fromPage, true);
      } else {
        paginateAndRender(true);
      }
      if (!preservePageSide) updateFmtButtons();
      return true;
    }
    if (needsReflow) {
      parsedBlocks = parseBlocks(docText);
      needsReflow = false;
      if (reflowBtn) reflowBtn.style.display = 'none';
      paginateAndRender(true);
      return true;
    }
    return false;
  }

  function ensureActiveBodyFocused() {
    if (activeBodyEl && activeBodyEl.isConnected && activeBodyEl.getAttribute('contenteditable') === 'true') {
      if (document.activeElement !== activeBodyEl) {
        activeBodyEl.focus();
        if (savedCaretRange && activeBodyEl.contains(savedCaretRange.startContainer)) {
          const s = window.getSelection();
          s.removeAllRanges();
          s.addRange(savedCaretRange);
        }
      }
      return activeBodyEl;
    }
    const target = getActiveTargetPage();
    const bEl = target.pageEl.querySelector('.bp-body');
    if (bEl && bEl.getAttribute('contenteditable') === 'true') {
      bEl.focus();
      activeBodyEl = bEl;
      captureEditingSnapshot(bEl);
      return bEl;
    }
    return null;
  }

  function updateFmtButtons() {
    const s = window.getSelection();
    const inside = activeBodyEl && s && s.rangeCount && activeBodyEl.contains(s.anchorNode);
    const setAct = (id, on) => overlay.querySelector(id)?.classList.toggle('active', !!on);
    if (!inside) {
      ['#bd-bold', '#bd-italic', '#bd-underline', '#bd-heading', '#bd-quote', '#bd-bullet'].forEach(id => setAct(id, false));
      return;
    }
    try {
      setAct('#bd-bold', document.queryCommandState('bold'));
      setAct('#bd-italic', document.queryCommandState('italic'));
      setAct('#bd-underline', document.queryCommandState('underline'));
    } catch {}
    const blkNode = (s.anchorNode.nodeType === Node.ELEMENT_NODE ? s.anchorNode : s.anchorNode.parentElement)?.closest('p, h2, h1, blockquote, div');
    setAct('#bd-heading', blkNode && (blkNode.tagName === 'H2' || blkNode.tagName === 'H1'));
    setAct('#bd-quote', blkNode && blkNode.classList.contains('ch-epigraph'));
    setAct('#bd-bullet', blkNode && blkNode.textContent.trim().startsWith('• '));
    const curAl = blkNode?.dataset?.align || '';
    setAct('#bd-al-left', curAl === 'left');
    setAct('#bd-al-center', curAl === 'center');
    setAct('#bd-al-right', curAl === 'right');
    setAct('#bd-al-justify', curAl === 'justify');
  }

  function setBlockAlignment(align) {
    if (!designerMode) toggleDesignerMode(true);
    const bEl = ensureActiveBodyFocused();
    if (!bEl) return;
    const s = window.getSelection();
    if (!s || !s.rangeCount) return;
    const range = s.getRangeAt(0);
    const targets = [];
    for (const ch of bEl.children) {
      if (ch.matches('figure.bk-fig, .bk-fsp, .ch-badge-wrap, .bk-pagebreak')) continue;
      try {
        if (range.intersectsNode(ch)) targets.push(ch);
      } catch {}
    }
    if (!targets.length) {
      const one = getCurrentEditBlockEl(bEl);
      if (one) targets.push(one);
    }
    if (!targets.length) return;
    pushUndo();
    for (const t of targets) {
      t.classList.remove('al-left', 'al-center', 'al-right', 'al-justify');
      if (t.dataset.align === align) {
        delete t.dataset.align;
      } else {
        t.dataset.align = align;
        t.classList.add(`al-${align}`);
      }
    }
    syncLivePageEdit(bEl);
    updateFmtButtons();
  }

  function runFormatCmd(cmd) {
    if (!designerMode) toggleDesignerMode(true);
    const bEl = ensureActiveBodyFocused();
    if (!bEl) return;
    pushUndo();
    document.execCommand(cmd, false, null);
    syncLivePageEdit(bEl);
    updateFmtButtons();
  }

  function getCurrentEditBlockEl(bEl) {
    const s = window.getSelection();
    if (!s || !s.rangeCount || !bEl.contains(s.anchorNode)) return null;
    let node = s.anchorNode.nodeType === Node.ELEMENT_NODE ? s.anchorNode : s.anchorNode.parentElement;
    while (node && node.parentElement !== bEl) node = node.parentElement;
    return node && node !== bEl ? node : null;
  }

  function toggleCurrentBlockType(kind) {
    if (!designerMode) toggleDesignerMode(true);
    const bEl = ensureActiveBodyFocused();
    if (!bEl) return;
    const blkEl = getCurrentEditBlockEl(bEl);
    if (!blkEl || blkEl.matches('figure.bk-fig, .bk-fsp, .ch-badge-wrap')) return;
    pushUndo();

    if (kind === 'heading') {
      if (blkEl.tagName === 'H2') {
        const p = document.createElement('p');
        p.innerHTML = blkEl.innerHTML;
        blkEl.replaceWith(p);
      } else {
        const h2 = document.createElement('h2');
        h2.textContent = blkEl.textContent.replace(/^•\s+/, '').trim() || 'New Chapter';
        blkEl.replaceWith(h2);
      }
      commitAndReflowNow();
    } else if (kind === 'quote') {
      if (blkEl.tagName === 'H2') {
        const p = document.createElement('p');
        p.className = 'ch-epigraph';
        p.innerHTML = blkEl.innerHTML;
        blkEl.replaceWith(p);
        commitAndReflowNow();
      } else {
        blkEl.classList.toggle('ch-epigraph');
        syncLivePageEdit(bEl);
        updateFmtButtons();
      }
    } else if (kind === 'bullet') {
      const txt = blkEl.textContent.trim();
      if (txt.startsWith('• ')) {
        blkEl.textContent = txt.slice(2);
      } else {
        blkEl.classList.remove('ch-epigraph');
        blkEl.textContent = `• ${txt}`;
      }
      syncLivePageEdit(bEl);
      updateFmtButtons();
    }
  }

  function insertManualPageBreak() {
    if (!designerMode) toggleDesignerMode(true);
    const bEl = ensureActiveBodyFocused();
    if (!bEl) return;
    pushUndo();
    const blkEl = getCurrentEditBlockEl(bEl);
    const pb = document.createElement('div');
    pb.className = 'bk-pagebreak';
    pb.setAttribute('contenteditable', 'false');
    pb.dataset.kind = 'pagebreak';
    pb.innerHTML = '<span>Page Break</span><button type="button" class="bk-pb-del" title="Remove Page Break">✕</button>';
    if (blkEl && blkEl.parentElement === bEl) blkEl.after(pb);
    else bEl.appendChild(pb);
    commitAndReflowNow();
    toast('Page Break inserted ✓', 'green');
  }

  // ---- Book Phonetic Transliteration (Ctrl+M + Candidate Chips) ----
  let bkManglishOn = Boolean(getActiveLang().itc);
  let bkLatinWord = '';
  let bkCandidates = [];
  let bkSuggestTimer = 0;
  const bkManglishBtn = overlay.querySelector('#bd-manglish');
  const bkManglishBar = overlay.querySelector('#bk-manglish-bar');

  function hideBkManglishBar() {
    bkLatinWord = '';
    bkCandidates = [];
    if (bkManglishBar) bkManglishBar.style.display = 'none';
  }

  function setBkManglish(on) {
    const lang = getActiveLang();
    if (!lang.itc) {
      bkManglishOn = false;
      if (bkManglishBtn) bkManglishBtn.style.display = 'none';
      hideBkManglishBar();
      return;
    }
    const label = lang.kbLabel || 'Translit';
    bkManglishOn = Boolean(on);
    if (bkManglishBtn) {
      bkManglishBtn.style.display = '';
      bkManglishBtn.title = `${label} phonetic typing: type English letters for ${lang.name} (Ctrl+M)`;
      bkManglishBtn.classList.toggle('active', bkManglishOn);
      bkManglishBtn.textContent = bkManglishOn ? `${label}: ON` : `${label}: OFF`;
    }
    if (!bkManglishOn) hideBkManglishBar();
  }
  setBkManglish(Boolean(getActiveLang().itc));
  state.onBookLanguageChanged = (nextLang) => {
    if (!document.body.contains(overlay)) return;
    const hint = overlay.querySelector('#bk-designer-hint');
    if (hint) hint.textContent = `Click any page text to edit · Ctrl+B/I/U${nextLang.itc ? ` · Ctrl+M ${nextLang.kbLabel}` : ''} · Alt+M Mic`;
    const ds = overlay.querySelector('#bk-dict-status');
    if (ds) ds.textContent = `Listening… speak in ${nextLang.name}`;
    hideBkManglishBar();
    setBkManglish(Boolean(nextLang.itc));
  };

  function getCaretWordInBody(bodyEl) {
    if (!bodyEl) return null;
    const s = window.getSelection();
    if (!s || !s.rangeCount) return null;
    const r = s.getRangeAt(0);
    if (!r.collapsed || !bodyEl.contains(r.startContainer)) return null;
    if (r.startContainer.nodeType !== Node.TEXT_NODE) return null;
    const node = r.startContainer;
    const offset = r.startOffset;
    const before = node.textContent.slice(0, offset);
    const m = /([A-Za-z]+)$/.exec(before);
    if (!m) return null;
    return { node, offset, word: m[1], startOffset: offset - m[1].length };
  }

  function commitBkManglish(idx, boundaryChar = '') {
    const choice = bkCandidates[idx];
    if (!choice || !activeBodyEl) return false;
    const info = getCaretWordInBody(activeBodyEl);
    if (!info) { hideBkManglishBar(); return false; }
    const r = document.createRange();
    r.setStart(info.node, info.startOffset);
    r.setEnd(info.node, info.offset);
    r.deleteContents();
    const txt = document.createTextNode(choice + (boundaryChar === '\n' ? '' : boundaryChar));
    r.insertNode(txt);
    r.setStartAfter(txt);
    r.collapse(true);
    const s = window.getSelection();
    s.removeAllRanges();
    s.addRange(r);
    savedCaretRange = r.cloneRange();
    hideBkManglishBar();
    syncLivePageEdit(activeBodyEl);
    return true;
  }

  function renderBkManglishBar() {
    if (!bkManglishOn || !bkLatinWord || !bkCandidates.length) {
      if (bkManglishBar) bkManglishBar.style.display = 'none';
      return;
    }
    bkManglishBar.style.display = 'flex';
    bkManglishBar.innerHTML = `
      <span class="ml-typing">${escapeHtml(bkLatinWord)}</span>
      ${bkCandidates.map((c, idx) => `
        <button class="ml-chip ${idx === 0 ? 'first' : ''}" data-idx="${idx}" title="Press ${idx + 1} or click">
          <span class="num">${idx + 1}</span>
          <span>${escapeHtml(c)}</span>
        </button>`).join('')}
      <span style="margin-left:auto;font-size:11px;color:var(--text-secondary);">Space = pick #1 · 1-${bkCandidates.length} = pick · Esc = keep</span>`;
    bkManglishBar.querySelectorAll('.ml-chip').forEach(btn => {
      btn.onmousedown = (ev) => {
        ev.preventDefault();
        commitBkManglish(parseInt(btn.dataset.idx, 10), ' ');
      };
    });
  }

  function refreshBkManglish() {
    const lang = getActiveLang();
    if (!bkManglishOn || !activeBodyEl || !lang.itc) { hideBkManglishBar(); return; }
    const info = getCaretWordInBody(activeBodyEl);
    if (!info) { hideBkManglishBar(); return; }
    const word = info.word;
    bkLatinWord = word;
    const cached = translitCache.get(`${lang.itc}|${word.toLowerCase()}`);
    const local = (lang.code === 'ml' && window.Manglish) ? window.Manglish.getCandidates(word) : [];
    bkCandidates = cached || local;
    renderBkManglishBar();
    if (cached) return;
    clearTimeout(bkSuggestTimer);
    bkSuggestTimer = setTimeout(async () => {
      const merged = await fetchTranslitCandidates(word, lang);
      if (merged.length && bkLatinWord === word && getActiveLang().code === lang.code) {
        bkCandidates = merged;
        renderBkManglishBar();
      }
    }, 55);
  }

  // ---- Book Voice Dictation (Mic Alt+M) ----
  const bkMicBtn = overlay.querySelector('#bd-mic');
  const bkDictBar = overlay.querySelector('#bk-dictation-bar');
  const bkDictStatus = overlay.querySelector('#bk-dict-status');
  const bkDictTimerEl = overlay.querySelector('#bk-dict-timer');
  const bkMeterFill = overlay.querySelector('#bk-mic-meter');
  let bkMic = { active: false, recorder: null, stream: null, chunks: [], timerId: 0, rafId: 0, audioCtx: null, startedAt: 0 };

  function cleanupBkMic() {
    clearInterval(bkMic.timerId);
    cancelAnimationFrame(bkMic.rafId);
    if (bkMic.stream) bkMic.stream.getTracks().forEach(t => { try { t.stop(); } catch {} });
    if (bkMic.audioCtx) { try { bkMic.audioCtx.close(); } catch {} }
    bkMic = { active: false, recorder: null, stream: null, chunks: [], timerId: 0, rafId: 0, audioCtx: null, startedAt: 0 };
    bkMicBtn?.classList.remove('recording');
    if (bkMicBtn) bkMicBtn.innerHTML = `${ICON.mic}<span>Mic</span>`;
    if (bkDictBar) bkDictBar.style.display = 'none';
    if (bkMeterFill) bkMeterFill.style.width = '0%';
  }

  function insertTextAtBookCaret(spokenText) {
    const clean = String(spokenText || '').trim();
    if (!clean) return;
    if (!designerMode) toggleDesignerMode(true);
    const bEl = ensureActiveBodyFocused();
    if (!bEl) return;
    pushUndo();
    const s = window.getSelection();
    let range = (s && s.rangeCount && bEl.contains(s.anchorNode)) ? s.getRangeAt(0) : null;
    if (!range) {
      range = document.createRange();
      const ps = bEl.querySelectorAll('p');
      const lastP = ps[ps.length - 1];
      if (lastP) range.selectNodeContents(lastP);
      else range.selectNodeContents(bEl);
      range.collapse(false);
    }
    range.deleteContents();
    const prefix = range.startContainer.nodeType === Node.TEXT_NODE && range.startOffset > 0 && !/\s$/.test(range.startContainer.textContent.slice(0, range.startOffset)) ? ' ' : '';
    const txtNode = document.createTextNode(prefix + clean + ' ');
    range.insertNode(txtNode);
    range.setStartAfter(txtNode);
    range.collapse(true);
    s.removeAllRanges();
    s.addRange(range);
    savedCaretRange = range.cloneRange();
    syncLivePageEdit(bEl);
  }

  async function startBkDictation() {
    if (bkMic.active) return;
    if (!designerMode) toggleDesignerMode(true);
    if (state.currentAudio && !state.currentAudio.paused && state.playerApi) state.playerApi.togglePlay();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus' : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '');
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      bkMic.active = true;
      bkMic.stream = stream;
      bkMic.recorder = recorder;
      bkMic.chunks = [];
      bkMic.startedAt = Date.now();
      recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) bkMic.chunks.push(ev.data); };

      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      bkMic.audioCtx = audioCtx;
      const dataArr = new Uint8Array(analyser.frequencyBinCount);
      const tickMeter = () => {
        if (!bkMic.active) return;
        analyser.getByteFrequencyData(dataArr);
        let sum = 0;
        for (let i = 0; i < dataArr.length; i++) sum += dataArr[i];
        bkMeterFill.style.width = Math.min(100, Math.round(((sum / dataArr.length) / 90) * 100)) + '%';
        bkMic.rafId = requestAnimationFrame(tickMeter);
      };
      tickMeter();
      bkMic.timerId = setInterval(() => { bkDictTimerEl.textContent = fmtT((Date.now() - bkMic.startedAt) / 1000); }, 250);

      bkMicBtn?.classList.add('recording');
      if (bkMicBtn) bkMicBtn.innerHTML = `${ICON.mic}<span>Listening…</span>`;
      bkDictStatus.textContent = `Listening… speak in ${getActiveLang().name}`;
      bkDictTimerEl.textContent = '0:00';
      bkDictBar.style.display = 'flex';
      recorder.start(250);
    } catch (err) {
      cleanupBkMic();
      toast('Microphone unavailable: ' + (err.message || err), 'red');
    }
  }

  async function stopBkDictation(cancel = false) {
    if (!bkMic.active || !bkMic.recorder) return;
    const rec = bkMic.recorder;
    if (cancel) {
      rec.onstop = () => cleanupBkMic();
      rec.stop();
      return;
    }
    bkDictStatus.textContent = 'Transcribing speech…';
    const blob = await new Promise((resolve) => {
      rec.onstop = () => resolve(new Blob(bkMic.chunks, { type: rec.mimeType || 'audio/webm' }));
      rec.stop();
    });
    cleanupBkMic();
    if (!blob || blob.size < 500) return toast('No speech captured');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    toast(`Converting voice to ${getActiveLang().name}…`);
    const tail = docText.slice(Math.max(0, docText.length - 160));
    const res = await window.air.dictateAudio({
      audioBase64: btoa(binary),
      mimeType: (blob.type || 'audio/webm').split(';')[0],
      glossaryTerms: state.glossary,
      contextTail: tail,
    });
    if (res?.ok && res.text) {
      insertTextAtBookCaret(res.text);
      toast('Voice text inserted ✓', 'green');
    } else if (res?.ok) {
      toast('No speech recognized');
    } else {
      toast('Voice dictation failed: ' + (res?.error || 'unknown error'), 'red');
    }
  }

  // ---- Book Find & Replace (Ctrl+F) ----
  const bkFindBar = overlay.querySelector('#bk-find-bar');
  const bkFindInp = overlay.querySelector('#bk-find-inp');
  const bkRepInp = overlay.querySelector('#bk-rep-inp');
  let lastFoundPage = -1;

  function toggleBkFind(force) {
    const show = typeof force === 'boolean' ? force : bkFindBar.style.display === 'none';
    bkFindBar.style.display = show ? 'flex' : 'none';
    if (show) { bkFindInp.focus(); bkFindInp.select(); }
  }

  function highlightMatchOnVisibleSpread(query) {
    for (const pEl of [leftEl, rightEl]) {
      const bEl = pEl.querySelector('.bp-body');
      if (!bEl) continue;
      const walker = document.createTreeWalker(bEl, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const idx = node.textContent.toLowerCase().indexOf(query.toLowerCase());
        if (idx >= 0) {
          const r = document.createRange();
          r.setStart(node, idx);
          r.setEnd(node, idx + query.length);
          const s = window.getSelection();
          s.removeAllRanges();
          s.addRange(r);
          return true;
        }
      }
    }
    return false;
  }

  function findNextInBook() {
    const q = bkFindInp.value;
    if (!q) return;
    commitAndReflowNow();
    finishPaginationSync();
    const ql = q.toLowerCase();
    for (let step = 1; step <= pages.length; step++) {
      const idx = (lastFoundPage + step) % pages.length;
      const tmp = document.createElement('div');
      tmp.innerHTML = pages[idx].html;
      if (tmp.textContent.toLowerCase().includes(ql)) {
        lastFoundPage = idx;
        spreadIdx = idx === 0 ? 0 : Math.floor((idx + 1) / 2);
        renderSpread();
        highlightMatchOnVisibleSpread(q);
        return;
      }
    }
    toast('Text not found in book');
  }

  function handlePagePointerDown(ev, pageEl, side) {
    if (!designerMode || captionEditing) return;
    const pIdx = parseInt(pageEl.dataset.pageIdx || '-1', 10);
    if (pIdx < 0) return;
    activePageSide = side;

    if (ev.target.closest('.bk-pb-del')) {
      ev.preventDefault();
      ev.stopPropagation();
      pushUndo();
      const pbEl = ev.target.closest('.bk-pagebreak');
      const bEl = pbEl?.closest('.bp-body');
      if (pbEl && bEl) {
        captureEditingSnapshot(bEl);
        pbEl.remove();
        syncLivePageEdit(bEl);
        commitAndReflowNow();
      }
      return;
    }

    const figEl = ev.target.closest('figure.bk-fig');
    if (figEl) {
      const id = figEl.dataset.imgId;
      const im = findImgObj(id);
      if (im) {
        commitAndReflowNow(true);
        sel = { type: 'img', id, pageIdx: im.pageIdx };
        syncDesignHud();
        beginImgMove(ev, im, pageEl);
        return;
      }
    }

    const badgeEl = ev.target.closest('.ch-badge-wrap');
    if (badgeEl) {
      commitAndReflowNow(true);
      sel = { type: 'title', pageIdx: pIdx };
      syncDesignHud();
      return;
    }

    if (sel) {
      sel = null;
      syncDesignHud();
    }
    const bEl = pageEl.querySelector('.bp-body');
    if (bEl && ev.target.closest('.bp-body')) {
      activeBodyEl = bEl;
      captureEditingSnapshot(bEl);
    }
  }

  for (const [el, side] of [[leftEl, 'left'], [rightEl, 'right']]) {
    el.addEventListener('pointerdown', (e) => handlePagePointerDown(e, el, side));
    el.addEventListener('input', (e) => {
      if (!designerMode) return;
      const bEl = el.querySelector('.bp-body');
      if (!bEl) return;
      activeBodyEl = bEl;
      syncLivePageEdit(bEl);
      refreshBkManglish();
      updateFmtButtons();
    });
    el.addEventListener('focusin', () => {
      if (!designerMode) return;
      const bEl = el.querySelector('.bp-body');
      if (bEl && bEl.getAttribute('contenteditable') === 'true') {
        activeBodyEl = bEl;
        captureEditingSnapshot(bEl);
        updateFmtButtons();
      }
    });
    el.addEventListener('focusout', () => {
      if (!designerMode) return;
      const bEl = el.querySelector('.bp-body');
      if (bEl && editingSnap && editingSnap.bodyEl === bEl) {
        syncLivePageEdit(bEl);
      }
    });
    el.addEventListener('keydown', (e) => {
      if (!designerMode) return;
      const bEl = el.querySelector('.bp-body');
      if (!bEl || e.target.closest('figure, input')) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); runFormatCmd('bold'); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') { e.preventDefault(); runFormatCmd('italic'); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') { e.preventDefault(); runFormatCmd('underline'); return; }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'h') { e.preventDefault(); toggleCurrentBlockType('heading'); return; }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') { e.preventDefault(); setBlockAlignment('left'); return; }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') { e.preventDefault(); setBlockAlignment('center'); return; }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'r') { e.preventDefault(); setBlockAlignment('right'); return; }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'j') { e.preventDefault(); setBlockAlignment('justify'); return; }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); insertManualPageBreak(); return; }

      const lang = getActiveLang();
      if (!bkManglishOn || !lang.itc) return;
      if (e.key === 'Escape' && bkCandidates.length) {
        e.preventDefault();
        hideBkManglishBar();
        return;
      }
      if (bkCandidates.length && /^[1-6]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const idx = parseInt(e.key, 10) - 1;
        if (idx < bkCandidates.length) {
          e.preventDefault();
          commitBkManglish(idx, ' ');
          return;
        }
      }
      if (e.key !== ' ' && e.key !== 'Enter' && !(/^[.,;:!?]$/.test(e.key))) return;
      const info = getCaretWordInBody(bEl);
      if (!info) return;
      const bChar = e.key === 'Enter' ? '\n' : e.key;
      if (bkCandidates.length && bkLatinWord.toLowerCase() === info.word.toLowerCase()) {
        e.preventDefault();
        commitBkManglish(0, bChar);
        return;
      }
      const cached = translitCache.get(`${lang.itc}|${info.word.toLowerCase()}`);
      if (cached && cached.length) {
        bkLatinWord = info.word;
        bkCandidates = cached;
        e.preventDefault();
        commitBkManglish(0, bChar);
        return;
      }
      if (lang.code === 'ml' && window.Manglish) {
        const tr = window.Manglish.transliterateLastWord(info.word);
        if (tr) {
          bkCandidates = [tr.malayalam];
          e.preventDefault();
          commitBkManglish(0, bChar);
          return;
        }
      }
      // For non-Malayalam languages, fetch async and replace word in place once ready
      const wordCopy = info.word;
      const nodeRef = info.node;
      fetchTranslitCandidates(wordCopy, lang).then((cands) => {
        if (!cands.length || getActiveLang().code !== lang.code || !nodeRef?.isConnected) return;
        const target = wordCopy + (bChar === '\n' ? '' : bChar);
        const posInNode = nodeRef.textContent.indexOf(target, Math.max(0, info.startOffset - 2));
        if (posInNode >= 0) {
          const r = document.createRange();
          r.setStart(nodeRef, posInNode);
          r.setEnd(nodeRef, posInNode + wordCopy.length);
          r.deleteContents();
          r.insertNode(document.createTextNode(cands[0]));
          syncLivePageEdit(bEl);
        }
      });
    });
    el.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        el.classList.add('drop-hover');
      }
    });
    el.addEventListener('dragleave', () => el.classList.remove('drop-hover'));
    el.addEventListener('drop', async (e) => {
      el.classList.remove('drop-hover');
      const file = e.dataTransfer?.files?.[0];
      if (!file || !/\.(png|jpe?g|webp|bmp)$/i.test(file.name)) return;
      e.preventDefault();
      let res;
      if (file.path && window.air.saveBookAsset) {
        res = await window.air.saveBookAsset({ srcImagePath: file.path, name: file.name });
      } else {
        const b64 = await new Promise((r) => {
          const fr = new FileReader();
          fr.onload = () => r(fr.result);
          fr.readAsDataURL(file);
        });
        res = await window.air.saveBookAsset({ base64: b64, name: file.name });
      }
      addImageToActivePage(res, e.clientX, e.clientY);
    });
  }

  // Prevent toolbar formatting buttons from stealing focus/selection
  overlay.querySelectorAll('.book-designer-bar .bd-btn').forEach(btn => {
    btn.addEventListener('mousedown', (e) => e.preventDefault());
  });

  const selChangeHandler = () => {
    if (!overlay.isConnected || !designerMode) return;
    const s = window.getSelection();
    if (s && s.rangeCount && activeBodyEl && activeBodyEl.contains(s.anchorNode)) {
      savedCaretRange = s.getRangeAt(0).cloneRange();
    }
    updateFmtButtons();
  };
  document.addEventListener('selectionchange', selChangeHandler);

  function toggleDesignerMode(force) {
    commitAndReflowNow();
    designerMode = typeof force === 'boolean' ? force : !designerMode;
    overlay.classList.toggle('designer-on', designerMode);
    designerBtn.classList.toggle('active', designerMode);
    if (!designerMode) {
      sel = null;
      captionEditing = false;
      activeSnapLines = [];
      setBkManglish(false);
      if (bkMic.active) stopBkDictation(true);
      stylePop.classList.remove('open');
      bkFindBar.style.display = 'none';
    } else {
      setBkManglish(Boolean(getActiveLang().itc));
    }
    applyEditableStateToSpread();
    syncDesignHud();
    requestAnimationFrame(updateScale);
    setTimeout(updateScale, 220);
  }

  designerBtn.onclick = () => toggleDesignerMode();

  // Designer Ribbon Button Actions
  bkManglishBtn.onclick = () => {
    setBkManglish(!bkManglishOn);
    ensureActiveBodyFocused();
  };
  bkMicBtn.onclick = () => (bkMic.active ? stopBkDictation(false) : startBkDictation());
  overlay.querySelector('#bk-mic-insert').onclick = () => stopBkDictation(false);
  overlay.querySelector('#bk-mic-cancel').onclick = () => stopBkDictation(true);

  overlay.querySelector('#bd-find').onclick = () => toggleBkFind();
  overlay.querySelector('#bk-find-close').onclick = () => toggleBkFind(false);
  overlay.querySelector('#bk-find-next').onclick = findNextInBook;
  bkFindInp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); findNextInBook(); } else if (e.key === 'Escape') toggleBkFind(false); };
  overlay.querySelector('#bk-rep-one').onclick = () => {
    const q = bkFindInp.value;
    if (!q) return;
    commitAndReflowNow();
    if (!docText.includes(q)) return toast('Not found');
    pushUndo();
    docText = docText.replace(q, bkRepInp.value);
    parsedBlocks = parseBlocks(docText);
    syncTextToParent(false);
    paginateAndRender(true);
    findNextInBook();
  };
  overlay.querySelector('#bk-rep-all').onclick = () => {
    const q = bkFindInp.value;
    if (!q) return;
    commitAndReflowNow();
    if (!docText.includes(q)) return toast('Not found');
    pushUndo();
    const count = docText.split(q).length - 1;
    docText = docText.split(q).join(bkRepInp.value);
    parsedBlocks = parseBlocks(docText);
    syncTextToParent(false);
    paginateAndRender(true);
    toast(`Replaced ${count} occurrence(s) ✓`, 'green');
  };

  overlay.querySelector('#bd-bold').onclick = () => runFormatCmd('bold');
  overlay.querySelector('#bd-italic').onclick = () => runFormatCmd('italic');
  overlay.querySelector('#bd-underline').onclick = () => runFormatCmd('underline');
  overlay.querySelector('#bd-clearfmt').onclick = () => runFormatCmd('removeFormat');
  overlay.querySelector('#bd-al-left').onclick = () => setBlockAlignment('left');
  overlay.querySelector('#bd-al-center').onclick = () => setBlockAlignment('center');
  overlay.querySelector('#bd-al-right').onclick = () => setBlockAlignment('right');
  overlay.querySelector('#bd-al-justify').onclick = () => setBlockAlignment('justify');
  overlay.querySelector('#bd-heading').onclick = () => toggleCurrentBlockType('heading');
  overlay.querySelector('#bd-quote').onclick = () => toggleCurrentBlockType('quote');
  overlay.querySelector('#bd-bullet').onclick = () => toggleCurrentBlockType('bullet');
  overlay.querySelector('#bd-pagebreak').onclick = insertManualPageBreak;
  reflowBtn.onclick = () => commitAndReflowNow();

  function confirmBookFullRewriteModal() {
    const isMac = /Mac/i.test(navigator.platform);
    const undoShortcut = isMac ? '⌘ + Z' : 'Ctrl + Z';
    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.style.zIndex = '10000';
      backdrop.innerHTML = `
        <div class="modal-card" style="width:460px;max-width:92vw;">
          <h2 style="margin-bottom:8px;">Rewrite entire transcript?</h2>
          <p style="margin:0 0 12px;color:var(--text-primary);font-size:14px;line-height:1.55;">
            No text is selected, so the <strong>entire transcription</strong> will be rewritten into smooth book narrative. Every detail, name, date, and remark will be preserved without omitting anything.
          </p>
          <p style="margin:0 0 14px;color:var(--text-secondary);font-size:13px;line-height:1.5;">
            You can reverse this anytime with <strong>${undoShortcut}</strong> (Undo).
          </p>
          <div style="padding:10px 12px;border-radius:10px;background:var(--accent-soft);border:1px solid var(--accent-container);font-size:12.5px;color:var(--text-secondary);line-height:1.45;">
            <strong style="color:var(--accent);">Hint:</strong> You can select a specific part of the conversation to rewrite only that section.
          </div>
          <div class="modal-actions" style="margin-top:18px;display:flex;justify-content:flex-end;gap:8px;">
            <button class="btn small" id="bkrw-cancel">Cancel</button>
            <button class="btn small primary" id="bkrw-confirm">Rewrite Entire Transcript</button>
          </div>
        </div>`;
      const finish = (ok) => { backdrop.remove(); resolve(ok); };
      backdrop.querySelector('#bkrw-cancel').onclick = () => finish(false);
      backdrop.querySelector('#bkrw-confirm').onclick = () => finish(true);
      backdrop.onclick = (e) => { if (e.target === backdrop) finish(false); };
      document.body.appendChild(backdrop);
    });
  }

  overlay.querySelector('#bd-ai-assist').onclick = async () => {
    const bEl = ensureActiveBodyFocused();
    const s = window.getSelection();
    const hasValidSel = Boolean(bEl && s && s.rangeCount && bEl.contains(s.anchorNode) && s.getRangeAt(0).toString().trim());

    if (!hasValidSel) {
      if (!docText.trim()) return toast('This transcript is empty');
      const confirmed = await confirmBookFullRewriteModal();
      if (!confirmed) return;
      const aiBtn = overlay.querySelector('#bd-ai-assist');
      const prevHtml = aiBtn.innerHTML;
      aiBtn.disabled = true;
      aiBtn.innerHTML = `${ICON.sparkle}<span>Rewriting all…</span>`;
      try {
        commitAndReflowNow();
        const res = await window.air.rewriteForBook({ selectedText: docText.trim(), contextBefore: '', contextAfter: '', fullDocument: true });
        if (res?.ok && res.text) {
          if (docText.trim().length >= 180 && res.text.trim().length < Math.floor(docText.trim().length * 0.35)) {
            toast('AI Rewrite returned incomplete text — original kept safe.', 'red');
            return;
          }
          pushUndo();
          docText = res.text;
          pages = paginateBook(docText, bookCfg);
          renderSpread();
          if (typeof onTextChange === 'function') onTextChange(docText, true);
          const isMac = /Mac/i.test(navigator.platform);
          toast(`Entire transcript rewritten ✓ (${isMac ? '⌘+Z' : 'Ctrl+Z'} to undo)`, 'green');
        } else {
          toast('AI Rewrite stopped — original kept safe: ' + (res?.error || 'unknown error'), 'red');
        }
      } catch (err) {
        toast('AI Rewrite failed: ' + (err?.message || err), 'red');
      } finally {
        aiBtn.disabled = false;
        aiBtn.innerHTML = prevHtml;
      }
      return;
    }

    const range = s.getRangeAt(0).cloneRange();
    const selectedText = range.toString().trim();

    const aiBtn = overlay.querySelector('#bd-ai-assist');
    const prevHtml = aiBtn.innerHTML;
    aiBtn.disabled = true;
    aiBtn.innerHTML = `${ICON.sparkle}<span>Rewriting…</span>`;

    // Capture context BEFORE wrapping selection in shimmer span
    const snap = captureEditingSnapshot(bEl);
    const beforeRange = document.createRange();
    beforeRange.selectNodeContents(bEl);
    beforeRange.setEnd(range.startContainer, range.startOffset);
    const afterRange = document.createRange();
    afterRange.selectNodeContents(bEl);
    afterRange.setStart(range.endContainer, range.endOffset);
    const pageBefore = beforeRange.toString().trim();
    const pageAfter = afterRange.toString().trim();
    const prevLines = (snap?.beforeLines || []).slice(-4).join('\n');
    const nextLines = (snap?.afterLines || []).slice(0, 3).join('\n');
    const contextBefore = [prevLines, pageBefore].filter(Boolean).join('\n').slice(-900);
    const contextAfter = [pageAfter, nextLines].filter(Boolean).join('\n').slice(0, 500);

    // Wrap live DOM selection in animated gradient shimmer + fade
    const shimmerEl = document.createElement('span');
    shimmerEl.className = 'ai-rewriting-shimmer';
    const origFrag = range.extractContents();
    shimmerEl.appendChild(origFrag);
    range.insertNode(shimmerEl);
    s.removeAllRanges();

    try {
      const res = await window.air.rewriteForBook({ selectedText, contextBefore, contextAfter });
      if (res?.ok && res.text) {
        // Restore original momentarily for Undo snapshot, or pushUndo before mutation
        pushUndo();
        const paras = res.text.split(/\n+/).map(t => t.trim()).filter(Boolean);
        const revealNodes = [];
        if (paras.length <= 1) {
          const rev = document.createElement('span');
          rev.className = 'ai-rewritten-reveal';
          rev.textContent = paras[0] || res.text;
          shimmerEl.replaceWith(rev);
          revealNodes.push(rev);
        } else {
          const frag = document.createDocumentFragment();
          paras.forEach(pt => {
            const p = document.createElement('p');
            p.className = 'ai-rewritten-reveal';
            p.textContent = pt;
            frag.appendChild(p);
            revealNodes.push(p);
          });
          shimmerEl.replaceWith(frag);
        }
        syncLivePageEdit(bEl);
        setTimeout(() => {
          if (!overlay.isConnected) return;
          revealNodes.forEach(n => n.classList.remove('ai-rewritten-reveal'));
          commitAndReflowNow();
        }, 1150);
        toast('Rewritten into book narrative ✓', 'green');
      } else {
        // Revert shimmer span back to original fragment on failure
        shimmerEl.replaceWith(shimmerEl.childNodes.length ? (() => { const f = document.createDocumentFragment(); while (shimmerEl.firstChild) f.appendChild(shimmerEl.firstChild); return f; })() : document.createTextNode(selectedText));
        toast('AI Rewrite failed: ' + (res?.error || 'unknown error'), 'red');
      }
    } catch (err) {
      shimmerEl.replaceWith(document.createTextNode(selectedText));
      toast('AI Rewrite failed: ' + String(err), 'red');
    } finally {
      aiBtn.disabled = false;
      aiBtn.innerHTML = prevHtml;
    }
  };

  // Aa Style Popover Wiring
  styleBtn.onclick = (e) => {
    e.stopPropagation();
    commitAndReflowNow();
    const isOpen = stylePop.classList.toggle('open');
    if (isOpen) {
      const r = styleBtn.getBoundingClientRect();
      const popW = 296;
      const leftPos = (r.left > popW + 24) ? (r.left - popW - 12) : Math.max(12, window.innerWidth - popW - 16);
      stylePop.style.left = `${leftPos}px`;
      stylePop.style.top = `${Math.min(window.innerHeight - 280, Math.max(60, r.top - 10))}px`;
      syncToolbarFromCfg();
    }
  };
  overlay.addEventListener('pointerdown', (e) => {
    if (stylePop.classList.contains('open') && !e.target.closest('#bk-style-pop, #bd-style-btn')) {
      stylePop.classList.remove('open');
    }
  });
  stylePop.querySelectorAll('#bsp-lh button').forEach(b => {
    b.onclick = () => {
      pushUndo();
      bookCfg.lineHeight = parseFloat(b.dataset.v);
      window.air.saveSettings({ bookLineHeight: bookCfg.lineHeight }).catch(() => {});
      syncToolbarFromCfg();
      paginateAndRender();
      scheduleSaveDesign();
    };
  });
  stylePop.querySelectorAll('#bsp-pg button').forEach(b => {
    b.onclick = () => { pushUndo(); design.paraGapPt = parseFloat(b.dataset.v); syncToolbarFromCfg(); paginateAndRender(); scheduleSaveDesign(); };
  });
  stylePop.querySelectorAll('#bsp-ind button').forEach(b => {
    b.onclick = () => { pushUndo(); design.paraIndentEm = parseFloat(b.dataset.v); syncToolbarFromCfg(); paginateAndRender(); scheduleSaveDesign(); };
  });
  stylePop.querySelectorAll('#bsp-align button').forEach(b => {
    b.onclick = () => { pushUndo(); design.textAlign = b.dataset.v; syncToolbarFromCfg(); paginateAndRender(); scheduleSaveDesign(); };
  });
  stylePop.querySelectorAll('#bsp-talign button').forEach(b => {
    b.onclick = () => { pushUndo(); design.titleAlign = b.dataset.v; syncToolbarFromCfg(); paginateAndRender(); scheduleSaveDesign(); };
  });
  stylePop.querySelector('#bsp-badge').onclick = () => { pushUndo(); design.showBadge = !design.showBadge; syncToolbarFromCfg(); paginateAndRender(); scheduleSaveDesign(); };
  stylePop.querySelector('#bsp-header').onclick = () => { pushUndo(); design.showHeader = !design.showHeader; syncToolbarFromCfg(); applyDesignCssVars(); syncDesignHud(); scheduleSaveDesign(); };

  overlay.querySelector('#bd-add-img').onclick = async () => {
    commitAndReflowNow();
    const res = await window.air.pickBookImage();
    if (res && res.ok) addImageToActivePage(res);
  };

  function restoreSnapshot(snapJson) {
    const prev = JSON.parse(snapJson);
    design = prev.design;
    Object.assign(bookCfg, prev.cfg);
    if (prev.text !== undefined && prev.text !== docText) {
      docText = prev.text;
      parsedBlocks = parseBlocks(docText);
      syncTextToParent(false);
    }
    editingSnap = null;
    needsReflow = false;
    if (reflowBtn) reflowBtn.style.display = 'none';
    syncToolbarFromCfg();
    paginateAndRender();
    scheduleSaveDesign();
  }

  undoBtn.onclick = () => {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify({ text: docText, design, cfg: { ...bookCfg } }));
    const next = undoStack.pop();
    restoreSnapshot(next);
    updateUndoRedoButtons();
  };
  redoBtn.onclick = () => {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify({ text: docText, design, cfg: { ...bookCfg } }));
    const next = redoStack.pop();
    restoreSnapshot(next);
    updateUndoRedoButtons();
  };

  overlay.querySelector('#bd-reset-sample').onclick = () => {
    commitAndReflowNow();
    pushUndo();
    bookCfg.size = 'Demy18';
    bookCfg.margin = 'book';
    bookCfg.fontPt = 9.5;
    bookCfg.lineHeight = 1.45;
    design.customMargins = null;
    design.titleGapPt = 16;
    design.paraGapPt = 1.5;
    design.paraIndentEm = 1.5;
    design.titleAlign = 'center';
    design.textAlign = 'justify';
    design.showBadge = true;
    design.showHeader = true;
    window.air.saveSettings({
      bookSize: bookCfg.size,
      bookMargin: bookCfg.margin,
      bookFontPt: bookCfg.fontPt,
      bookLineHeight: bookCfg.lineHeight,
    }).catch(() => {});
    syncToolbarFromCfg();
    paginateAndRender();
    scheduleSaveDesign();
    toast('Applied Sample Book typography & margins ✓', 'green');
  };

  function turnPage(dir) {
    if (isTurning) return;
    commitAndReflowNow();
    if (dir === 'next') {
      ensurePagesUpTo((spreadIdx + 1) * 2 + 2);
    }
    const maxSpread = Math.floor(pages.length / 2);
    if (dir === 'next' && spreadIdx >= maxSpread) return;
    if (dir === 'prev' && spreadIdx <= 0) return;
    isTurning = true;
    sel = null;
    captionEditing = false;
    hideBkManglishBar();
    if (designerMode) syncDesignHud();

    const spec = getSpec();
    const padTop = Math.round(spec.padTopMm * MM_TO_PX);
    const padSide = Math.round(spec.padSideMm * MM_TO_PX);
    const padBot = Math.round(spec.padBotMm * MM_TO_PX);
    const padCss = `${padTop}px ${padSide}px ${padBot}px ${padSide}px`;

    const oldSpread = spreadIdx;
    const newSpread = dir === 'next' ? oldSpread + 1 : oldSpread - 1;

    const leaf = document.createElement('div');
    leaf.className = `book-flip-leaf dir-${dir}`;

    if (dir === 'next') {
      const front = pageData(oldSpread * 2, false);
      const back = pageData(newSpread * 2 - 1, false);
      const newRight = pageData(newSpread * 2, false);
      leaf.innerHTML = `
        <div class="leaf-face front book-page right ${front.isChapter ? 'is-chapter' : ''}" style="padding:${padCss};">${front.html}<div class="leaf-shadow"></div></div>
        <div class="leaf-face back book-page left ${back.isChapter ? 'is-chapter' : ''}" style="padding:${padCss};">${back.html}<div class="leaf-shadow"></div></div>`;
      rightEl.classList.toggle('is-chapter', newRight.isChapter);
      rightEl.innerHTML = newRight.html;
    } else {
      const front = pageData(oldSpread * 2 - 1, false);
      const back = pageData(newSpread * 2, false);
      const newLeft = pageData(newSpread * 2 - 1, newSpread === 0);
      leaf.innerHTML = `
        <div class="leaf-face front book-page left ${front.isChapter ? 'is-chapter' : ''}" style="padding:${padCss};">${front.html}<div class="leaf-shadow"></div></div>
        <div class="leaf-face back book-page right ${back.isChapter ? 'is-chapter' : ''}" style="padding:${padCss};">${back.html}<div class="leaf-shadow"></div></div>`;
      leftEl.classList.toggle('is-chapter', newLeft.isChapter);
      leftEl.innerHTML = newLeft.html;
    }

    spreadEl.appendChild(leaf);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => leaf.classList.add('turning'));
    });

    setTimeout(() => {
      spreadIdx = newSpread;
      leaf.remove();
      renderSpread();
      isTurning = false;
    }, 660);
  }

  prevBtn.onclick = () => turnPage('prev');
  nextBtn.onclick = () => turnPage('next');
  overlay.querySelector('#bk-hot-left').onclick = () => turnPage('prev');
  overlay.querySelector('#bk-hot-right').onclick = () => turnPage('next');

  overlay.querySelector('#bk-size').onchange = (e) => {
    commitAndReflowNow();
    bookCfg.size = e.target.value;
    window.air.saveSettings({ bookSize: bookCfg.size }).catch(() => {});
    paginateAndRender();
    scheduleSaveDesign();
  };
  overlay.querySelector('#bk-font-dec').onclick = () => {
    commitAndReflowNow();
    bookCfg.fontPt = Math.max(8.5, Math.round((bookCfg.fontPt - 0.5) * 10) / 10);
    overlay.querySelector('#bk-font-lbl').textContent = bookCfg.fontPt + 'pt';
    window.air.saveSettings({ bookFontPt: bookCfg.fontPt }).catch(() => {});
    paginateAndRender();
    scheduleSaveDesign();
  };
  overlay.querySelector('#bk-font-inc').onclick = () => {
    commitAndReflowNow();
    bookCfg.fontPt = Math.min(13.5, Math.round((bookCfg.fontPt + 0.5) * 10) / 10);
    overlay.querySelector('#bk-font-lbl').textContent = bookCfg.fontPt + 'pt';
    window.air.saveSettings({ bookFontPt: bookCfg.fontPt }).catch(() => {});
    paginateAndRender();
    scheduleSaveDesign();
  };
  overlay.querySelectorAll('[data-margin]').forEach(btn => {
    btn.onclick = () => {
      commitAndReflowNow();
      design.customMargins = null;
      overlay.querySelectorAll('[data-margin]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      bookCfg.margin = btn.dataset.margin;
      window.air.saveSettings({ bookMargin: bookCfg.margin }).catch(() => {});
      paginateAndRender();
      scheduleSaveDesign();
    };
  });
  overlay.querySelectorAll('[data-lh]').forEach(btn => {
    btn.onclick = () => {
      commitAndReflowNow();
      overlay.querySelectorAll('[data-lh]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      bookCfg.lineHeight = parseFloat(btn.dataset.lh);
      window.air.saveSettings({ bookLineHeight: bookCfg.lineHeight }).catch(() => {});
      syncToolbarFromCfg();
      paginateAndRender();
      scheduleSaveDesign();
    };
  });

  overlay.querySelector('#bk-export-pdf').onclick = async () => {
    commitAndReflowNow();
    toast('Creating Print-Ready Book PDF…');
    finishPaginationSync();
    const res = await window.air.exportBookPdf({
      title,
      srcPath,
      pages,
      spec: getSpec(),
    });
    if (res.ok) toast('Print-Ready Book PDF saved next to transcript ✓', 'green');
    else toast('Export failed: ' + res.error, 'red');
  };

  const pasteHandler = async (e) => {
    const items = e.clipboardData?.items;
    if (items) {
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          e.preventDefault();
          const blob = item.getAsFile();
          if (!blob) return;
          const b64 = await new Promise((r) => {
            const fr = new FileReader();
            fr.onload = () => r(fr.result);
            fr.readAsDataURL(blob);
          });
          const res = await window.air.saveBookAsset({ base64: b64, name: 'pasted.png' });
          addImageToActivePage(res);
          return;
        }
      }
    }
    // Strip ugly web fonts/colors when pasting plain text into a book page
    if (designerMode && e.target.closest('.bp-body[contenteditable="true"]')) {
      const plain = e.clipboardData?.getData('text/plain');
      if (plain !== undefined) {
        e.preventDefault();
        document.execCommand('insertText', false, plain);
      }
    }
  };

  let isClosingBook = false;
  const closeBook = (notifyRemote = true) => {
    if (isClosingBook) return;
    isClosingBook = true;
    commitAndReflowNow();
    if (bkMic.active) stopBkDictation(true);
    cleanupPaginator();
    syncTextToParent(true);
    scheduleSaveDesign(true);
    window.removeEventListener('resize', updateScale);
    document.removeEventListener('keydown', bookKeys);
    document.removeEventListener('paste', pasteHandler);
    document.removeEventListener('selectionchange', selChangeHandler);
    state.bookApi = null;
    if (typeof opts.onClose === 'function') opts.onClose(notifyRemote);
    overlay.classList.add('book-closing');
    setTimeout(() => { overlay.remove(); }, 185);
  };

  // Live update API so typing/AI Rewrite on the other monitor streams seamlessly into Book View
  state.bookApi = {
    path: srcPath,
    updateText: (newText) => {
      const next = String(newText || '');
      if (next === docText || isClosingBook) return;
      docText = next;
      parsedBlocks = parseBlocks(docText);
      const keepSpread = spreadIdx;
      paginateAndRender(false);
      spreadIdx = Math.min(keepSpread, Math.max(0, Math.floor((pages.length - 1) / 2)));
      renderSpread();
    },
    close: (notifyRemote = false) => closeBook(notifyRemote),
  };
  const bookKeys = (e) => {
    if (captionEditing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      commitAndReflowNow();
      syncTextToParent(true);
      scheduleSaveDesign(true);
      toast('Saved & synced ✓', 'green');
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      if (!designerMode) toggleDesignerMode(true);
      toggleBkFind(true);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
      if (!getActiveLang().itc) return;
      e.preventDefault();
      if (!designerMode) toggleDesignerMode(true);
      setBkManglish(!bkManglishOn);
      if (bkManglishOn) ensureActiveBodyFocused();
      return;
    }
    if (e.altKey && e.key.toLowerCase() === 'm') {
      e.preventDefault();
      if (bkMic.active) stopBkDictation(false);
      else startBkDictation();
      return;
    }

    const inTextEdit = !!(
      e.target?.closest?.('.bp-body[contenteditable="true"]') ||
      document.activeElement?.closest?.('.bp-body[contenteditable="true"]') ||
      e.target?.closest?.('#bk-find-bar')
    );
    if ((e.key === 'Delete' || e.key === 'Backspace') && !inTextEdit) {
      if (designerMode && sel?.type === 'img') {
        e.preventDefault();
        deleteSelectedImage();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !inTextEdit && designerMode) {
      if (undoStack.length) { e.preventDefault(); undoBtn.click(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z')) && !inTextEdit && designerMode) {
      if (redoStack.length) { e.preventDefault(); redoBtn.click(); }
      return;
    }
    if (inTextEdit) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (bkCandidates.length) hideBkManglishBar();
        else if (bkFindBar.style.display === 'flex') toggleBkFind(false);
        else { commitAndReflowNow(); document.activeElement?.blur(); }
      }
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); turnPage('next'); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); turnPage('prev'); }
    else if (e.key === 'Escape') {
      e.preventDefault();
      if (stylePop.classList.contains('open')) stylePop.classList.remove('open');
      else if (bkFindBar.style.display === 'flex') toggleBkFind(false);
      else if (overlay.classList.contains('book-zen')) setZenMode(false);
      else if (sel) { sel = null; syncDesignHud(); }
      else closeBook();
    }
  };
  overlay.querySelector('#bk-close').onclick = closeBook;
  const zenBtn = overlay.querySelector('#bk-zen');
  const setZenMode = (on) => {
    overlay.classList.toggle('book-zen', Boolean(on));
    requestAnimationFrame(updateScale);
    setTimeout(updateScale, 200);
  };
  if (zenBtn) zenBtn.onclick = () => setZenMode(!overlay.classList.contains('book-zen'));
  overlay.querySelector('#bk-zen-zone')?.addEventListener('mouseenter', () => {
    if (overlay.classList.contains('book-zen')) setZenMode(false);
  });
  window.addEventListener('resize', updateScale);
  document.addEventListener('keydown', bookKeys);
  document.addEventListener('paste', pasteHandler);

  // Instant initial pagination on mount
  requestAnimationFrame(() => paginateAndRender(true));

  // Load persisted book design (if any) right after mount without blocking first frame
  if (srcPath && window.air.loadBookDesign) {
    window.air.loadBookDesign(srcPath).then(res => {
      if (!overlay.isConnected || !res?.ok || !res.design) return;
      const d = res.design;
      design = {
        ...design,
        customMargins: d.customMargins || null,
        titleGapPt: d.titleGapPt ?? design.titleGapPt,
        paraGapPt: d.paraGapPt ?? design.paraGapPt,
        paraIndentEm: d.paraIndentEm ?? design.paraIndentEm,
        titleAlign: d.titleAlign || 'center',
        textAlign: d.textAlign || 'justify',
        showBadge: d.showBadge !== false,
        showHeader: d.showHeader !== false,
        images: Array.isArray(d.images) ? d.images : [],
      };
      if (d.bookSize) bookCfg.size = d.bookSize;
      if (d.bookMargin) bookCfg.margin = d.bookMargin;
      if (d.bookFontPt) bookCfg.fontPt = Number(d.bookFontPt);
      if (d.bookLineHeight) bookCfg.lineHeight = Number(d.bookLineHeight);
      syncToolbarFromCfg();
      paginateAndRender(true);
    }).catch(() => {});
  }
}

function keyHandler(e) {
  if (!state.active) return;
  if (document.querySelector('.book-overlay')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); doExport(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
    const fb = document.getElementById('find-bar');
    if (fb) { e.preventDefault(); fb.style.display = fb.style.display === 'none' ? 'flex' : 'none'; if (fb.style.display === 'flex') document.getElementById('find-input')?.focus(); }
  }
  if ((e.ctrlKey || e.metaKey) && e.code === 'Space' && state.playerApi) {
    e.preventDefault();
    state.playerApi.togglePlay();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowLeft' && state.playerApi) {
    e.preventDefault();
    state.playerApi.skip(-3);
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowRight' && state.playerApi) {
    e.preventDefault();
    state.playerApi.skip(3);
  }
  if (e.altKey && e.key.toLowerCase() === 'm' && state.toggleMic) {
    e.preventDefault();
    state.toggleMic();
  }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    const ta = document.getElementById('editor');
    if (ta) { ta.value = state.active.original; saveNow(true); }
  }
}

function updateStats() {
  const ta = document.getElementById('editor');
  if (!ta) return;
  const words = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0;
  document.getElementById('stat-words').textContent = `${words} words · ${ta.value.length} chars`;
}

async function saveNow(force = false) {
  if (!state.active) return;
  const ta = document.getElementById('editor');
  if (!ta) return;
  await window.air.writeText(state.active.path, ta.value);
  state.dirty = false;
  const statSave = document.getElementById('stat-save');
  if (statSave) statSave.textContent = force ? 'Restored · syncing…' : 'Syncing…';
  const title = state.active.name.replace(/\.txt$/i, '');
  const pushRes = await window.air.pushEdit(title, ta.value);
  if (statSave) {
    statSave.textContent = pushRes && pushRes.ok
      ? (force ? 'Restored & Synced ✓' : 'Synced ✓')
      : 'Saved locally (will sync when online)';
  }
  refreshLibrary();
  window.air.dualSend?.({ type: 'doc-saved', path: state.active.path, title });
}

async function doExport() {
  clearTimeout(state.saveTimer);
  const ta = document.getElementById('editor');
  if (!ta || !state.active) return;
  await window.air.writeText(state.active.path, ta.value);
  const title = state.active.name.replace(/\.txt$/i, '');
  toast('Exporting DOCX + PDF…');
  const res = await window.air.exportDocxPdf({ title, text: ta.value, srcPath: state.active.path });
  if (res.ok) {
    toast(`Exported: ${title}.docx + .pdf — saved next to the transcript`, 'green');
  } else {
    toast('Export failed: ' + res.error, 'red');
  }
}

// ---------- boot ----------
(async () => {
  try {
    const s = await window.air.getSettings();
    if (s) state.settings = { playbackSpeed: 1, geminiApiKey: '', language: 'ml', ...s };
    if (state.settings.accentColor) applyAccent(state.settings.accentColor);
    updateLangBadge();
  } catch {}

  await refreshLibrary();
  clearEditor();

  // Initialize Dual Monitor status & cross-window live sync
  try {
    const ds = await window.air.dualGetStatus?.();
    if (ds) applyDualStatus(ds);
  } catch {}
  window.air.onDualStatus?.((_, ds) => applyDualStatus(ds));
  window.air.onDualMessage?.(async (_, msg) => {
    if (!msg) return;
    if (msg.type === 'open-file' && msg.file) {
      await refreshLibrary();
      await openFile(msg.file);
    } else if (msg.type === 'open-audio' && msg.file) {
      await refreshLibrary();
      await openAudio(msg.file);
    } else if (msg.type === 'restore-active' && msg.file && !IS_EDITOR_DECK) {
      await refreshLibrary();
      if (msg.fileType === 'audio') await openAudio(msg.file);
      else await openFile(msg.file);
    } else if (msg.type === 'doc-saved') {
      await refreshLibrary();
      if (!IS_EDITOR_DECK && state.dual.active) renderDualDeckPane();
    } else if (msg.type === 'settings-changed' && msg.settings) {
      state.settings = { ...state.settings, ...msg.settings };
      if (msg.theme) applyTheme(msg.theme);
      applyAccent(state.settings.accentColor || 'purple');
      updateLangBadge();
      state.onLanguageChanged?.(getActiveLang());
      state.onBookLanguageChanged?.(getActiveLang());
    } else if (msg.type === 'open-book' && IS_EDITOR_DECK) {
      document.getElementById('btn-book-view')?.click();
    } else if (msg.type === 'dual-book-enter' && IS_EDITOR_DECK && msg.file) {
      await refreshLibrary();
      await openFile(msg.file);
      const base = msg.file.name.replace(/\.txt$/i, '');
      const ta = document.getElementById('editor');
      const liveText = (typeof msg.text === 'string' && msg.text.length) ? msg.text : (ta ? ta.value : '');
      if (ta && ta.value !== liveText) ta.value = liveText;
      if (state.bookApi && state.bookApi.path === msg.file.path) {
        state.bookApi.updateText(liveText);
      } else {
        if (state.bookApi) state.bookApi.close(false);
        openBookStudio(base, liveText, msg.file.path, {
          dualBook: true,
          onTextChange: (updatedText, immediate = false) => {
            if (ta && updatedText !== ta.value) ta.value = updatedText;
            window.air.dualSend({ type: 'book-live-text', path: msg.file.path, text: updatedText });
            if (state.active) {
              clearTimeout(state.saveTimer);
              if (immediate) saveNow();
              else state.saveTimer = setTimeout(saveNow, 600);
            }
          },
          onClose: (notifyRemote) => {
            if (notifyRemote !== false) window.air.dualSend({ type: 'dual-book-exit' });
          },
        });
      }
    } else if (msg.type === 'dual-book-request' && !IS_EDITOR_DECK && msg.file) {
      state.dualBookMode = true;
      state.dualRemoteActive = msg.file;
      document.body.classList.remove('dual-library-deck');
      document.body.classList.add('dual-book-editor');
      await openFile(msg.file);
      const ta = document.getElementById('editor');
      if (ta && typeof msg.text === 'string' && ta.value !== msg.text) ta.value = msg.text;
    } else if (msg.type === 'dual-book-exit') {
      if (IS_EDITOR_DECK && state.bookApi) state.bookApi.close(false);
      if (!IS_EDITOR_DECK && state.dualBookMode) exitDualBookMode(false);
    } else if (msg.type === 'book-live-text') {
      if (IS_EDITOR_DECK && state.bookApi && state.bookApi.path === msg.path) {
        const ta = document.getElementById('editor');
        if (ta && ta.value !== msg.text) ta.value = msg.text;
        state.bookApi.updateText(msg.text);
      } else if (!IS_EDITOR_DECK && state.dualBookMode && state.active?.path === msg.path) {
        const ta = document.getElementById('editor');
        if (ta && ta.value !== msg.text) {
          const prevStart = ta.selectionStart;
          const prevScroll = ta.scrollTop;
          ta.value = msg.text;
          try { ta.setSelectionRange(prevStart, prevStart); } catch {}
          ta.scrollTop = prevScroll;
          updateStats();
        }
      }
    } else if (msg.type === 'do-export' && IS_EDITOR_DECK) {
      doExport();
    }
  });

  window.air.onInboxUpdated(() => { refreshLibrary(); });
  window.air.onCloudFileSynced(async (_, d) => {
    toast(`Synced: ${d.title}`, 'green');
    await refreshLibrary();
    // If the currently open transcript was updated from the server, reload it seamlessly
    if (d.path && state.active && state.active.path === d.path && !state.dirty && /\.txt$/i.test(d.path)) {
      const res = await window.air.readText(d.path);
      const ta = document.getElementById('editor');
      if (res.ok && ta && ta.value !== res.text) {
        ta.value = res.text;
        state.active.original = res.text;
        updateStats();
      }
    }
  });
  window.air.onCloudStatus((_, d) => {
    cloudBadge.innerHTML = d.ok
      ? `☁ <span class="green">synced ${new Date(d.lastSync).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>`
      : `<span class="red">offline</span>`;
  });
  window.air.onToast((_, msg) => {
    if (msg && typeof msg === 'object') toast(msg.text || '', msg.color || 'green');
    else toast(msg, 'green');
  });
})();
