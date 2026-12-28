/* AI Recorder Web Companion — strictly zero hardcoded secrets or server URLs */
(function () {
  const LS = {
    theme: 'air-site-theme',
    accent: 'air-site-accent',
    settings: 'air-web-settings',
    docs: 'air-web-docs',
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

  const ACCENTS = {
    purple:  { dark: ['#B69DFF', '#8B5CF6', '#2C214A', 'rgba(182, 157, 255, 0.16)'], light: ['#6D3FD1', '#5B21B6', '#EDE9FE', 'rgba(109, 63, 209, 0.12)'] },
    blue:    { dark: ['#60A5FA', '#3B82F6', '#1E3A5F', 'rgba(96, 165, 250, 0.16)'],  light: ['#2563EB', '#1D4ED8', '#DBEAFE', 'rgba(37, 99, 235, 0.12)'] },
    teal:    { dark: ['#2DD4BF', '#14B8A6', '#134E4A', 'rgba(45, 212, 191, 0.16)'],  light: ['#0D9488', '#0F766E', '#CCFBF1', 'rgba(13, 148, 136, 0.12)'] },
    emerald: { dark: ['#34D399', '#10B981', '#14532D', 'rgba(52, 211, 153, 0.16)'],  light: ['#059669', '#047857', '#D1FAE5', 'rgba(5, 150, 105, 0.12)'] },
    amber:   { dark: ['#FBBF24', '#F59E0B', '#583B0B', 'rgba(251, 191, 36, 0.16)'],  light: ['#D97706', '#B45309', '#FEF3C7', 'rgba(217, 119, 6, 0.12)'] },
    rose:    { dark: ['#FB7185', '#F43F5E', '#5C1B29', 'rgba(251, 113, 133, 0.16)'], light: ['#E11D48', '#BE123C', '#FFE4E6', 'rgba(225, 29, 72, 0.12)'] },
  };

  const SUN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5 5l1.6 1.6M17.4 17.4L19 19M19 5l-1.6 1.6M6.6 17.4L5 19"/></svg>';
  const MOON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/></svg>';

  const state = {
    settings: loadJson(LS.settings, { geminiKeys: [], syncUrl: '', syncKey: '' }),
    docs: loadJson(LS.docs, {}), // key -> { id, title, content, updatedAt, synced, cloudId }
    remoteAudio: [], // [{ id, title, kind, size, updated_at }]
    tab: 'transcripts',
    activeTitle: null,
    viewMode: 'editor',
    manglishOn: true,
    manglishWord: '',
    manglishWordRange: null,
    manglishSuggestions: [],
    manglishCache: new Map(),
    undoText: null,
    voiceRec: null,
    voiceListening: false,
    mediaRecorder: null,
    recChunks: [],
    recTimer: null,
    recStartMs: 0,
    audioObjectUrl: null,
    fontSize: parseInt(localStorage.getItem(LS.fontSize) || '17', 10) || 17,
    saveTimer: null,
    mergeOrder: [],
    segments: [],
  };

  const $ = (id) => document.getElementById(id);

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
  function toast(msg, kind = '') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = msg;
    $('toast-stack').appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }
  function setBusy(text) {
    if (text) {
      $('busy-text').textContent = text;
      $('modal-busy').removeAttribute('hidden');
    } else {
      $('modal-busy').setAttribute('hidden', '');
    }
  }
  function openModal(id) { $(id).removeAttribute('hidden'); }
  function closeModal(id) { $(id).setAttribute('hidden', ''); }
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(btn.dataset.close));
  });
  document.querySelectorAll('.modal-backdrop').forEach(bd => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd && bd.id !== 'modal-busy') bd.setAttribute('hidden', '');
    });
  });

  // Theme & Accent
  function applyAccent(name) {
    const key = ACCENTS[name] ? name : 'purple';
    const mode = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    const [accent, deep, container, soft] = ACCENTS[key][mode];
    const st = document.documentElement.style;
    document.documentElement.setAttribute('data-accent', key);
    st.setProperty('--accent', accent);
    st.setProperty('--accent-deep', deep);
    st.setProperty('--accent-container', container);
    st.setProperty('--accent-soft', soft);
    document.querySelectorAll('.accent-swatch').forEach(s => s.classList.toggle('active', s.dataset.accent === key));
    try { localStorage.setItem(LS.accent, key); } catch {}
  }
  function applyTheme(mode) {
    const next = mode === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    $('btn-theme').innerHTML = next === 'dark' ? SUN_SVG : MOON_SVG;
    let acc = 'purple';
    try { acc = localStorage.getItem(LS.accent) || 'purple'; } catch {}
    applyAccent(acc);
    try { localStorage.setItem(LS.theme, next); } catch {}
  }
  applyTheme(localStorage.getItem(LS.theme) || 'dark');
  $('btn-theme').addEventListener('click', () => {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });
  document.querySelectorAll('.accent-swatch').forEach(s => {
    s.addEventListener('click', () => applyAccent(s.dataset.accent));
  });

  // Sidebar mobile toggle
  $('btn-sidebar-toggle').addEventListener('click', () => $('sidebar').classList.toggle('open'));

  // Font size
  function applyFontSize() {
    state.fontSize = Math.max(13, Math.min(28, state.fontSize));
    $('editor-textarea').style.fontSize = `${state.fontSize}px`;
    try { localStorage.setItem(LS.fontSize, String(state.fontSize)); } catch {}
  }
  applyFontSize();
  $('btn-font-dec').addEventListener('click', () => { state.fontSize -= 1; applyFontSize(); });
  $('btn-font-inc').addEventListener('click', () => { state.fontSize += 1; applyFontSize(); });

  // Cloud Sync helpers
  function hasSync() {
    return Boolean((state.settings.syncUrl || '').trim() && (state.settings.syncKey || '').trim());
  }
  function syncBase() {
    return String(state.settings.syncUrl || '').trim().replace(/\/+$/, '');
  }
  function setSyncBadge(text, cls = '') {
    const el = $('sync-status');
    el.textContent = text;
    el.className = `sync-status ${cls}`;
  }

  async function syncPullAll(silent = false) {
    if (!hasSync()) {
      setSyncBadge('Not connected', '');
      if (!silent) openSettings();
      return;
    }
    setSyncBadge('Syncing…', '');
    try {
      const resp = await fetch(`${syncBase()}/list?since=0`, {
        headers: { 'X-API-Key': state.settings.syncKey },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const files = Array.isArray(data.files) ? data.files : [];
      state.remoteAudio = files.filter(f => AUDIO_KINDS.has(String(f.kind || '').toLowerCase()));

      let pulled = 0;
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
            loaded: local?.loaded && local?.updatedAt >= serverMs,
            content: local?.content || '',
          };
          pulled++;
        } else if (!local.cloudId) {
          local.cloudId = rf.id;
        }
      }
      saveJson(LS.docs, state.docs);
      const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setSyncBadge(`Synced ${t}`, 'ok');
      renderSidebar();
      if (!silent) toast(`Synced ✓ (${remoteTxt.length} transcripts, ${state.remoteAudio.length} audio)`, 'ok');
      if (state.activeTitle && state.docs[state.activeTitle.toLowerCase()] && !state.docs[state.activeTitle.toLowerCase()].loaded) {
        await loadDocContent(state.activeTitle);
      }
      if (pulled > 0 && state.viewMode === 'preview') renderPreview();
    } catch (e) {
      setSyncBadge('Sync error', 'err');
      if (!silent) toast(`Sync failed: ${e.message}`, 'err');
    }
  }

  async function pushDocToCloud(doc) {
    if (!hasSync()) return false;
    try {
      const url = `${syncBase()}/upload?title=${encodeURIComponent(doc.title)}&kind=txt&origin=web`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'X-API-Key': state.settings.syncKey, 'Content-Type': 'text/plain; charset=utf-8' },
        body: new Blob([doc.content || ''], { type: 'text/plain;charset=utf-8' }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const res = await resp.json();
      doc.cloudId = res.id || doc.cloudId;
      doc.updatedAt = res.updated_at || Date.now();
      doc.size = res.size || (doc.content || '').length;
      doc.synced = true;
      saveJson(LS.docs, state.docs);
      renderSidebar();
      return true;
    } catch (e) {
      toast(`Cloud upload failed: ${e.message}`, 'err');
      return false;
    }
  }

  async function loadDocContent(title) {
    const key = title.toLowerCase();
    const doc = state.docs[key];
    if (!doc) return;
    if (doc.cloudId && !doc.loaded && hasSync()) {
      setBusy(`Loading "${doc.title}"…`);
      try {
        const resp = await fetch(`${syncBase()}/file?id=${encodeURIComponent(doc.cloudId)}`, {
          headers: { 'X-API-Key': state.settings.syncKey },
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        doc.content = await resp.text();
        doc.loaded = true;
        saveJson(LS.docs, state.docs);
      } catch (e) {
        toast(`Could not load transcript: ${e.message}`, 'err');
      } finally {
        setBusy('');
      }
    }
    state.activeTitle = doc.title;
    state.undoText = null;
    $('chip-undo').setAttribute('hidden', '');
    $('empty-stage').setAttribute('hidden', '');
    $('doc-stage').removeAttribute('hidden');
    $('doc-title').value = doc.title;
    $('editor-textarea').value = doc.content || '';
    $('save-badge').textContent = doc.synced ? 'Synced' : 'Local';
    updateStats();
    renderSidebar();
    attachMatchingAudio(doc.title);
    if (state.viewMode === 'preview') renderPreview();
    $('sidebar').classList.remove('open');
  }

  async function attachMatchingAudio(title) {
    const norm = cleanTitle(title).toLowerCase();
    const match = state.remoteAudio.find(a => cleanTitle(a.title).toLowerCase() === norm);
    const bar = $('audio-bar');
    const audioEl = $('audio-el');
    if (state.audioObjectUrl) {
      URL.revokeObjectURL(state.audioObjectUrl);
      state.audioObjectUrl = null;
    }
    if (!match || !hasSync() || state.viewMode !== 'preview') {
      bar.setAttribute('hidden', '');
      audioEl.removeAttribute('src');
      return;
    }
    try {
      const resp = await fetch(`${syncBase()}/file?id=${encodeURIComponent(match.id)}`, {
        headers: { 'X-API-Key': state.settings.syncKey },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      state.audioObjectUrl = URL.createObjectURL(blob);
      audioEl.src = state.audioObjectUrl;
      audioEl.playbackRate = parseFloat($('audio-speed').value || '1');
      bar.removeAttribute('hidden');
    } catch {
      bar.setAttribute('hidden', '');
    }
  }
  $('audio-speed').addEventListener('change', () => {
    $('audio-el').playbackRate = parseFloat($('audio-speed').value || '1');
  });

  // Render Sidebar
  function renderSidebar() {
    const list = $('file-list');
    const q = ($('search-input').value || '').trim().toLowerCase();
    if (state.tab === 'transcripts') {
      const items = Object.values(state.docs)
        .filter(d => !q || d.title.toLowerCase().includes(q))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      if (!items.length) {
        list.innerHTML = `<div class="empty-list">${q ? 'No matching transcripts.' : 'No transcripts yet. Sync with your server or create one.'}</div>`;
        return;
      }
      list.innerHTML = items.map(d => {
        const active = state.activeTitle && d.title.toLowerCase() === state.activeTitle.toLowerCase();
        const kb = Math.max(1, Math.round((d.size || (d.content || '').length) / 1024));
        const when = d.updatedAt ? new Date(d.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
        return `<button class="file-item ${active ? 'active' : ''}" data-title="${esc(d.title)}">
          <div class="file-item-title">${esc(d.title)}</div>
          <div class="file-item-meta">
            <span class="${d.synced ? 'badge-cloud' : 'badge-local'}">${d.synced ? '☁ synced' : '● local'}</span>
            <span>${kb} KB</span>
            <span>${esc(when)}</span>
          </div>
        </button>`;
      }).join('');
      list.querySelectorAll('.file-item').forEach(btn => {
        btn.addEventListener('click', () => loadDocContent(btn.dataset.title));
      });
    } else {
      const items = state.remoteAudio
        .filter(a => !q || String(a.title || '').toLowerCase().includes(q))
        .sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
      if (!items.length) {
        list.innerHTML = `<div class="empty-list">${q ? 'No matching audio files.' : 'No synced audio files yet.'}</div>`;
        return;
      }
      list.innerHTML = items.map(a => {
        const mb = ((a.size || 0) / (1024 * 1024)).toFixed(1);
        return `<button class="file-item" data-audio-id="${esc(a.id)}" data-audio-title="${esc(a.title)}" data-audio-kind="${esc(a.kind)}">
          <div class="file-item-title">🎧 ${esc(a.title)}</div>
          <div class="file-item-meta">
            <span>${esc(String(a.kind || '').toUpperCase())}</span>
            <span>${mb} MB</span>
            <span class="badge-cloud">Transcribe →</span>
          </div>
        </button>`;
      }).join('');
      list.querySelectorAll('.file-item').forEach(btn => {
        btn.addEventListener('click', () => transcribeRemoteAudio(btn.dataset.audioId, btn.dataset.audioTitle, btn.dataset.audioKind));
      });
    }
  }

  document.querySelectorAll('.tab-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      state.tab = pill.dataset.tab;
      document.querySelectorAll('.tab-pill').forEach(p => p.classList.toggle('active', p === pill));
      renderSidebar();
    });
  });
  $('search-input').addEventListener('input', renderSidebar);

  // Create new doc
  function createDoc(title, content = '', pushNow = false) {
    const clean = cleanTitle(title);
    const key = clean.toLowerCase();
    state.docs[key] = {
      title: clean,
      content,
      updatedAt: Date.now(),
      size: content.length,
      synced: false,
      loaded: true,
      cloudId: state.docs[key]?.cloudId || null,
    };
    saveJson(LS.docs, state.docs);
    loadDocContent(clean);
    if (pushNow && hasSync()) pushDocToCloud(state.docs[key]);
  }
  $('btn-new-doc').addEventListener('click', () => {
    const name = prompt('New transcript title:', `Note_${new Date().toISOString().slice(0, 10)}`);
    if (name && name.trim()) createDoc(name.trim(), '');
  });
  $('btn-empty-new').addEventListener('click', () => $('btn-new-doc').click());

  // Autosave on edit
  function updateStats() {
    const txt = $('editor-textarea').value || '';
    const words = txt.trim() ? txt.trim().split(/\s+/).length : 0;
    $('word-stats').textContent = `${words} words · ${txt.length} chars`;
  }
  function scheduleSave() {
    if (!state.activeTitle) return;
    const key = state.activeTitle.toLowerCase();
    const doc = state.docs[key];
    if (!doc) return;
    doc.content = $('editor-textarea').value;
    doc.size = doc.content.length;
    doc.updatedAt = Date.now();
    doc.synced = false;
    $('save-badge').textContent = 'Saving…';
    updateStats();
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(async () => {
      saveJson(LS.docs, state.docs);
      renderSidebar();
      if (hasSync()) {
        const ok = await pushDocToCloud(doc);
        $('save-badge').textContent = ok ? 'Synced' : 'Local';
      } else {
        $('save-badge').textContent = 'Saved locally';
      }
    }, 900);
  }

  $('doc-title').addEventListener('change', () => {
    if (!state.activeTitle) return;
    const oldKey = state.activeTitle.toLowerCase();
    const nextTitle = cleanTitle($('doc-title').value);
    const nextKey = nextTitle.toLowerCase();
    if (oldKey === nextKey) return;
    const doc = state.docs[oldKey];
    if (!doc) return;
    delete state.docs[oldKey];
    doc.title = nextTitle;
    doc.updatedAt = Date.now();
    doc.synced = false;
    state.docs[nextKey] = doc;
    state.activeTitle = nextTitle;
    saveJson(LS.docs, state.docs);
    renderSidebar();
  });

  $('btn-push').addEventListener('click', async () => {
    if (!state.activeTitle) return;
    if (!hasSync()) return openSettings();
    const doc = state.docs[state.activeTitle.toLowerCase()];
    doc.content = $('editor-textarea').value;
    doc.updatedAt = Date.now();
    const ok = await pushDocToCloud(doc);
    if (ok) {
      $('save-badge').textContent = 'Synced';
      toast('Synced to cloud ✓', 'ok');
    }
  });

  $('btn-delete-doc').addEventListener('click', async () => {
    if (!state.activeTitle) return;
    const key = state.activeTitle.toLowerCase();
    const doc = state.docs[key];
    if (!confirm(`Delete "${doc.title}"?${doc.cloudId && hasSync() ? ' (Also removes from Cloud Sync server.)' : ''}`)) return;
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
    state.activeTitle = null;
    $('doc-stage').setAttribute('hidden', '');
    $('empty-stage').removeAttribute('hidden');
    renderSidebar();
    toast('Deleted', 'ok');
  });

  // Preview / Editor toggle with timestamped audio highlight
  function parseSegments(raw) {
    const lines = String(raw || '').split('\n');
    const re = /^[\[\(](\d{1,2}:)?(\d{1,2}):(\d{2})[\]\)]\s*(.*)$/;
    const segs = [];
    let cur = null;
    for (const line of lines) {
      const m = line.trim().match(re);
      if (m) {
        if (cur && cur.text.trim()) segs.push(cur);
        const h = parseInt((m[1] || '').replace(':', '') || '0', 10);
        const min = parseInt(m[2], 10);
        const sec = parseInt(m[3], 10);
        cur = {
          startMs: (h * 3600 + min * 60 + sec) * 1000,
          label: h > 0 ? `${h}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`,
          text: m[4] || '',
        };
      } else {
        if (!cur) cur = { startMs: -1, label: '', text: '' };
        cur.text += (cur.text ? '\n' : '') + line;
      }
    }
    if (cur && cur.text.trim()) segs.push(cur);
    return segs;
  }

  function renderPreview() {
    const raw = $('editor-textarea').value || '';
    state.segments = parseSegments(raw);
    const wrap = $('preview-wrap');
    if (!state.segments.length) {
      wrap.innerHTML = '<div class="empty-list">No transcript content yet.</div>';
      return;
    }
    wrap.innerHTML = state.segments.map((s, idx) => `
      <div class="seg-card" data-idx="${idx}" data-start="${s.startMs}">
        ${s.label ? `<div class="seg-time">[${esc(s.label)}]</div>` : ''}
        <div class="seg-text">${esc(s.text.trim())}</div>
      </div>`).join('');
    wrap.querySelectorAll('.seg-card').forEach(card => {
      card.addEventListener('click', () => {
        const startMs = parseInt(card.dataset.start, 10);
        const audioEl = $('audio-el');
        if (startMs >= 0 && audioEl.src) {
          audioEl.currentTime = startMs / 1000;
          audioEl.play().catch(() => {});
        }
      });
    });
  }

  $('audio-el').addEventListener('timeupdate', () => {
    if (state.viewMode !== 'preview' || !state.segments.length) return;
    const ms = $('audio-el').currentTime * 1000;
    const durMs = ($('audio-el').duration || 0) * 1000;
    const hasTs = state.segments.some(s => s.startMs >= 0);
    let activeIdx = -1;
    if (hasTs) {
      for (let i = 0; i < state.segments.length; i++) {
        if (state.segments[i].startMs >= 0 && state.segments[i].startMs <= ms) activeIdx = i;
      }
    } else if (durMs > 0) {
      activeIdx = Math.min(state.segments.length - 1, Math.floor((ms / durMs) * state.segments.length));
    }
    $('preview-wrap').querySelectorAll('.seg-card').forEach((el, idx) => {
      el.classList.toggle('active', idx === activeIdx);
    });
  });

  function setViewMode(mode) {
    state.viewMode = mode;
    $('mode-editor').classList.toggle('active', mode === 'editor');
    $('mode-preview').classList.toggle('active', mode === 'preview');
    if (mode === 'preview') {
      $('editor-toolbar').setAttribute('hidden', '');
      $('manglish-bar').setAttribute('hidden', '');
      $('voice-preview').setAttribute('hidden', '');
      $('editor-wrap').setAttribute('hidden', '');
      $('preview-wrap').removeAttribute('hidden');
      renderPreview();
      if (state.activeTitle) attachMatchingAudio(state.activeTitle);
    } else {
      $('audio-bar').setAttribute('hidden', '');
      $('editor-toolbar').removeAttribute('hidden');
      $('editor-wrap').removeAttribute('hidden');
      $('preview-wrap').setAttribute('hidden', '');
    }
  }
  $('mode-editor').addEventListener('click', () => setViewMode('editor'));
  $('mode-preview').addEventListener('click', () => setViewMode('preview'));

  // Manglish transliteration
  async function fetchManglish(word) {
    const clean = word.trim();
    if (!clean || !/^[A-Za-z]+$/.test(clean)) return [];
    const k = clean.toLowerCase();
    if (state.manglishCache.has(k)) return state.manglishCache.get(k);
    try {
      const url = `https://inputtools.google.com/request?text=${encodeURIComponent(clean)}&itc=ml-t-i0-und&num=5&cp=0&cs=1&ie=utf-8&oe=utf-8&app=airecorder`;
      const resp = await fetch(url);
      if (!resp.ok) return [];
      const data = await resp.json();
      const list = (data && data[0] === 'SUCCESS' && data[1]?.[0]?.[1]) || [];
      if (list.length) state.manglishCache.set(k, list);
      return list;
    } catch {
      return [];
    }
  }
  function renderManglishBar() {
    const bar = $('manglish-bar');
    if (!state.manglishOn || !state.manglishSuggestions.length) {
      bar.setAttribute('hidden', '');
      bar.innerHTML = '';
      return;
    }
    bar.innerHTML = state.manglishSuggestions.map(c => `<button class="ml-chip" type="button" data-word="${esc(c)}">${esc(c)}</button>`).join('');
    bar.removeAttribute('hidden');
    bar.querySelectorAll('.ml-chip').forEach(btn => {
      btn.addEventListener('click', () => replaceManglishWord(btn.dataset.word));
    });
  }
  function replaceManglishWord(word) {
    const ta = $('editor-textarea');
    const r = state.manglishWordRange;
    if (!r) return;
    const before = ta.value.slice(0, r.start);
    const after = ta.value.slice(r.end);
    const rep = word + ' ';
    ta.value = before + rep + after;
    const pos = before.length + rep.length;
    ta.selectionStart = ta.selectionEnd = pos;
    ta.focus();
    state.manglishWord = '';
    state.manglishWordRange = null;
    state.manglishSuggestions = [];
    renderManglishBar();
    scheduleSave();
  }

  let mlFetchTimer = null;
  $('editor-textarea').addEventListener('input', (e) => {
    scheduleSave();
    if (!state.manglishOn) return;
    const ta = e.target;
    const cursor = ta.selectionStart;
    const text = ta.value;
    if (e.inputType === 'insertText' && e.data === ' ' && cursor >= 2 && /[A-Za-z]/.test(text[cursor - 2])) {
      let s = cursor - 1;
      while (s > 0 && /[A-Za-z]/.test(text[s - 1])) s--;
      const latin = text.slice(s, cursor - 1);
      const cached = state.manglishCache.get(latin.toLowerCase());
      if (cached?.length) {
        const top = cached[0];
        ta.value = text.slice(0, s) + top + text.slice(cursor - 1);
        ta.selectionStart = ta.selectionEnd = s + top.length + 1;
        state.manglishSuggestions = [];
        renderManglishBar();
        scheduleSave();
        return;
      }
      fetchManglish(latin).then(list => {
        if (list.length && ta.value.slice(s, cursor - 1) === latin) {
          const top = list[0];
          const delta = top.length - latin.length;
          const oldPos = ta.selectionStart;
          ta.value = ta.value.slice(0, s) + top + ta.value.slice(cursor - 1);
          ta.selectionStart = ta.selectionEnd = oldPos + (oldPos >= cursor - 1 ? delta : 0);
          scheduleSave();
        }
      });
      return;
    }
    let s = cursor;
    while (s > 0 && /[A-Za-z]/.test(text[s - 1])) s--;
    const word = text.slice(s, cursor);
    if (word) {
      state.manglishWord = word;
      state.manglishWordRange = { start: s, end: cursor };
      clearTimeout(mlFetchTimer);
      mlFetchTimer = setTimeout(async () => {
        const list = await fetchManglish(word);
        if (state.manglishWord === word) {
          state.manglishSuggestions = list;
          renderManglishBar();
        }
      }, 60);
    } else {
      state.manglishWord = '';
      state.manglishWordRange = null;
      state.manglishSuggestions = [];
      renderManglishBar();
    }
  });

  $('chip-manglish').addEventListener('click', () => {
    state.manglishOn = !state.manglishOn;
    $('chip-manglish').classList.toggle('active', state.manglishOn);
    $('chip-manglish').innerHTML = `<span>അ Manglish ${state.manglishOn ? 'ON' : 'OFF'}</span>`;
    if (!state.manglishOn) { state.manglishSuggestions = []; renderManglishBar(); }
  });

  // Voice Typing (Web Speech API ml-IN)
  $('chip-voice').addEventListener('click', () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return toast('Voice typing requires Chrome, Edge, or Safari.', 'err');
    if (state.voiceListening) {
      state.voiceListening = false;
      try { state.voiceRec?.stop(); } catch {}
      $('chip-voice').classList.remove('listening');
      $('chip-voice').innerHTML = '<span>🎤 Voice Type</span>';
      $('voice-preview').setAttribute('hidden', '');
      return;
    }
    const rec = new SR();
    rec.lang = 'ml-IN';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const t = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) {
          const ta = $('editor-textarea');
          const s = ta.selectionStart;
          const e = ta.selectionEnd;
          const pad = s > 0 && !/\s/.test(ta.value[s - 1]) ? ' ' : '';
          const ins = pad + t.trim() + ' ';
          ta.value = ta.value.slice(0, s) + ins + ta.value.slice(e);
          ta.selectionStart = ta.selectionEnd = s + ins.length;
          scheduleSave();
        } else {
          interim += t;
        }
      }
      if (interim) {
        $('voice-preview').textContent = `🎤 ${interim}`;
        $('voice-preview').removeAttribute('hidden');
      } else {
        $('voice-preview').setAttribute('hidden', '');
      }
    };
    rec.onerror = (ev) => {
      toast(`Voice typing error: ${ev.error}`, 'err');
    };
    rec.onend = () => {
      if (state.voiceListening) { try { rec.start(); } catch {} }
    };
    state.voiceRec = rec;
    state.voiceListening = true;
    rec.start();
    $('chip-voice').classList.add('listening');
    $('chip-voice').innerHTML = '<span>⏹ Listening…</span>';
  });

  // Gemini API helper with multi-key + multi-model fallback
  async function callGemini(parts, maxOutputTokens = 8192) {
    const keys = (state.settings.geminiKeys || []).map(k => k.trim()).filter(Boolean);
    if (!keys.length) {
      openSettings();
      throw new Error('Add your Gemini API key in Settings first.');
    }
    const body = JSON.stringify({
      contents: [{ parts }],
      generationConfig: { temperature: 0.1, maxOutputTokens },
    });
    let lastErr = null;
    for (const key of keys) {
      for (const model of GEMINI_MODELS) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
          const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
          });
          if (!resp.ok) {
            const errTxt = await resp.text();
            lastErr = new Error(`${model} HTTP ${resp.status}: ${errTxt.slice(0, 140)}`);
            if ([401, 403, 429].includes(resp.status)) break; // next key
            continue; // next model
          }
          const json = await resp.json();
          const out = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
          if (out) return out;
        } catch (e) {
          lastErr = e;
        }
      }
    }
    throw lastErr || new Error('Gemini request failed');
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
      fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
  }

  // AI Rewrite
  $('chip-rewrite').addEventListener('click', async () => {
    const ta = $('editor-textarea');
    const s = Math.min(ta.selectionStart, ta.selectionEnd);
    const e = Math.max(ta.selectionStart, ta.selectionEnd);
    const selected = ta.value.slice(s, e).trim();
    if (!selected) {
      return toast('Select a sentence or paragraph first for AI Rewrite.', 'err');
    }
    const before = ta.value.slice(Math.max(0, s - 450), s);
    const after = ta.value.slice(e, e + 250);
    const prompt = `Rewrite ONLY <<<SELECTED>>> into seamless first-person Malayalam book prose.
- Merge Q&A/interview lines into direct first-person narrative. Remove speaker labels (**വ്യക്തി 1:**, etc.).
- Preserve every fact, name, place, date, and emotional detail accurately.
- Match tone, tense, and continuity with BEFORE and AFTER without repeating them.
- Output ONLY the rewritten Malayalam text with no commentary.

BEFORE: ${before || '(start)'}
<<<SELECTED>>>
${selected}
<<<END>>>
AFTER: ${after || '(end)'}`;
    $('rewrite-shimmer').removeAttribute('hidden');
    try {
      const rewritten = await callGemini([{ text: prompt }], Math.min(4096, Math.max(512, selected.length * 2)));
      state.undoText = ta.value;
      ta.value = ta.value.slice(0, s) + rewritten + ta.value.slice(e);
      ta.selectionStart = s;
      ta.selectionEnd = s + rewritten.length;
      $('chip-undo').removeAttribute('hidden');
      scheduleSave();
      toast('Rewritten ✓ (tap Undo to revert)', 'ok');
    } catch (err) {
      toast(err.message || 'AI Rewrite failed', 'err');
    } finally {
      $('rewrite-shimmer').setAttribute('hidden', '');
    }
  });
  $('chip-undo').addEventListener('click', () => {
    if (state.undoText === null) return;
    $('editor-textarea').value = state.undoText;
    state.undoText = null;
    $('chip-undo').setAttribute('hidden', '');
    scheduleSave();
  });

  // Copy
  $('chip-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('editor-textarea').value || '');
      toast('Copied to clipboard ✓', 'ok');
    } catch {
      toast('Copy failed', 'err');
    }
  });

  // Transcribe Audio (local file or remote cloud audio)
  async function transcribeBlob(blob, mimeType, title) {
    setBusy(`Transcribing "${title}" with Gemini…`);
    try {
      const b64 = await blobToBase64(blob);
      const prompt = `Transcribe this Malayalam/English audio verbatim into accurate Unicode Malayalam.
- Preserve speaker turns (**വ്യക്തി 1:**, **വ്യക്തി 2:**, etc.) and add [MM:SS] timestamps at paragraph breaks.
- Output ONLY the transcript with proper Malayalam chillus (ൻ, ർ, ൽ, ൾ, ൺ) and punctuation.`;
      const text = await callGemini([
        { inline_data: { mime_type: mimeType || 'audio/mp3', data: b64 } },
        { text: prompt },
      ], 16384);
      createDoc(title, text, true);
      toast('Transcription complete ✓', 'ok');
    } catch (err) {
      toast(err.message || 'Transcription failed', 'err');
    } finally {
      setBusy('');
    }
  }

  async function transcribeRemoteAudio(id, title, kind) {
    if (!hasSync()) return openSettings();
    setBusy(`Downloading "${title}" from Sync Server…`);
    try {
      const resp = await fetch(`${syncBase()}/file?id=${encodeURIComponent(id)}`, {
        headers: { 'X-API-Key': state.settings.syncKey },
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      if (blob.size > 18 * 1024 * 1024) {
        setBusy('');
        return toast('Audio exceeds 18 MB browser inline limit — transcribe it in Desktop/Android app.', 'err');
      }
      await transcribeBlob(blob, `audio/${kind === 'm4a' ? 'mp4' : kind || 'mpeg'}`, title);
    } catch (e) {
      setBusy('');
      toast(e.message, 'err');
    }
  }

  $('btn-transcribe-open').addEventListener('click', () => $('input-audio-file').click());
  $('input-audio-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 18 * 1024 * 1024) {
      return toast('For audio over 18 MB, use the Android or Desktop app for chunked upload.', 'err');
    }
    const title = file.name.replace(/\.[^.]+$/, '');
    await transcribeBlob(file, file.type || 'audio/mpeg', title);
  });

  // Record from Microphone
  $('btn-record-open').addEventListener('click', () => {
    $('record-timer').textContent = '00:00';
    $('record-status').textContent = 'Ready to record from your microphone.';
    $('btn-rec-start').removeAttribute('hidden');
    $('btn-rec-stop').setAttribute('hidden', '');
    openModal('modal-record');
  });
  $('btn-rec-start').addEventListener('click', async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      state.recChunks = [];
      mr.ondataavailable = (ev) => { if (ev.data.size > 0) state.recChunks.push(ev.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        clearInterval(state.recTimer);
        closeModal('modal-record');
        const blob = new Blob(state.recChunks, { type: mr.mimeType || 'audio/webm' });
        const title = `Recording_${new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '')}`;
        await transcribeBlob(blob, blob.type, title);
      };
      state.mediaRecorder = mr;
      mr.start();
      state.recStartMs = Date.now();
      $('btn-rec-start').setAttribute('hidden', '');
      $('btn-rec-stop').removeAttribute('hidden');
      $('record-status').textContent = 'Recording… speak clearly into your microphone.';
      state.recTimer = setInterval(() => {
        const s = Math.floor((Date.now() - state.recStartMs) / 1000);
        $('record-timer').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      }, 250);
    } catch (err) {
      toast(`Microphone access failed: ${err.message}`, 'err');
    }
  });
  $('btn-rec-stop').addEventListener('click', () => {
    if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
      state.mediaRecorder.stop();
    }
  });

  // Scan & OCR (Images / PDF)
  $('btn-ocr-open').addEventListener('click', () => $('input-ocr-file').click());
  $('input-ocr-file').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const prompt = `Extract ALL readable text from this document/page into clean Unicode Malayalam.
- Preserve natural paragraph breaks, English proper nouns, numbers, and proper chillus (ൻ, ർ, ൽ, ൾ, ൺ).
- Output ONLY the extracted text with no commentary.`;
    const pages = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setBusy(`Running OCR on page ${i + 1} of ${files.length}…`);
        const b64 = await blobToBase64(f);
        const text = await callGemini([
          { inline_data: { mime_type: f.type || 'image/jpeg', data: b64 } },
          { text: prompt },
        ], 16384);
        if (text) pages.push(text.trim());
      }
      const title = files.length === 1 ? files[0].name.replace(/\.[^.]+$/, '') : `OCR_Scan_${new Date().toISOString().slice(0, 10)}`;
      createDoc(title, pages.join('\n\n'), true);
      toast(`OCR extracted ${pages.length} page(s) ✓`, 'ok');
    } catch (err) {
      toast(err.message || 'OCR failed', 'err');
    } finally {
      setBusy('');
    }
  });

  // Merge Docs
  $('btn-merge-open').addEventListener('click', () => {
    const docs = Object.values(state.docs).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (docs.length < 2) return toast('Need at least 2 transcripts to merge.', 'err');
    state.mergeOrder = [];
    $('merge-doc-title').value = `Merged_${new Date().toISOString().slice(0, 10)}`;
    const list = $('merge-list');
    list.innerHTML = docs.map(d => `<div class="merge-item" data-title="${esc(d.title)}">
      <span>${esc(d.title)}</span>
      <span class="merge-order"></span>
    </div>`).join('');
    $('btn-confirm-merge').disabled = true;
    $('btn-confirm-merge').textContent = 'Merge (0)';
    list.querySelectorAll('.merge-item').forEach(el => {
      el.addEventListener('click', () => {
        const t = el.dataset.title;
        const idx = state.mergeOrder.indexOf(t);
        if (idx >= 0) state.mergeOrder.splice(idx, 1);
        else state.mergeOrder.push(t);
        list.querySelectorAll('.merge-item').forEach(item => {
          const i = state.mergeOrder.indexOf(item.dataset.title);
          item.classList.toggle('selected', i >= 0);
          item.querySelector('.merge-order').textContent = i >= 0 ? `#${i + 1}` : '';
        });
        $('btn-confirm-merge').disabled = state.mergeOrder.length < 2;
        $('btn-confirm-merge').textContent = `Merge (${state.mergeOrder.length})`;
      });
    });
    openModal('modal-merge');
  });
  $('btn-confirm-merge').addEventListener('click', async () => {
    const title = cleanTitle($('merge-doc-title').value || 'Merged');
    setBusy('Merging selected transcripts…');
    try {
      const parts = [];
      for (const t of state.mergeOrder) {
        const doc = state.docs[t.toLowerCase()];
        if (!doc) continue;
        if (doc.cloudId && !doc.loaded && hasSync()) {
          const resp = await fetch(`${syncBase()}/file?id=${encodeURIComponent(doc.cloudId)}`, {
            headers: { 'X-API-Key': state.settings.syncKey },
          });
          if (resp.ok) {
            doc.content = await resp.text();
            doc.loaded = true;
          }
        }
        parts.push(`## ${doc.title}\n\n${(doc.content || '').trim()}`);
      }
      saveJson(LS.docs, state.docs);
      closeModal('modal-merge');
      createDoc(title, parts.join('\n\n---\n\n'), true);
      toast(`Merged ${parts.length} documents ✓`, 'ok');
    } catch (e) {
      toast(`Merge failed: ${e.message}`, 'err');
    } finally {
      setBusy('');
    }
  });

  // Export
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $('btn-share').addEventListener('click', () => openModal('modal-export'));
  $('exp-txt').addEventListener('click', () => {
    const name = cleanTitle($('doc-title').value || 'Transcript');
    downloadBlob(new Blob([$('editor-textarea').value || ''], { type: 'text/plain;charset=utf-8' }), `${name}.txt`);
    closeModal('modal-export');
  });
  $('exp-doc').addEventListener('click', () => {
    const name = cleanTitle($('doc-title').value || 'Transcript');
    const paras = ($('editor-textarea').value || '').split(/\n\n+/).map(p => `<p>${esc(p).replace(/\n/g, '<br/>')}</p>`).join('');
    const html = `<html><head><meta charset="utf-8"><title>${esc(name)}</title></head><body style="font-family:'Noto Sans Malayalam',Arial,sans-serif;line-height:1.7;"><h1>${esc(name)}</h1>${paras}</body></html>`;
    downloadBlob(new Blob(['\ufeff', html], { type: 'application/msword' }), `${name}.doc`);
    closeModal('modal-export');
  });
  $('exp-pdf').addEventListener('click', () => {
    closeModal('modal-export');
    setViewMode('editor');
    setTimeout(() => window.print(), 120);
  });

  // Settings Modal
  function openSettings() {
    $('set-gemini-keys').value = (state.settings.geminiKeys || []).join('\n');
    $('set-sync-url').value = state.settings.syncUrl || '';
    $('set-sync-key').value = state.settings.syncKey || '';
    $('test-sync-result').textContent = '';
    openModal('modal-settings');
  }
  $('btn-settings').addEventListener('click', openSettings);
  $('btn-empty-settings').addEventListener('click', openSettings);
  $('btn-sync').addEventListener('click', () => syncPullAll(false));

  $('btn-test-sync').addEventListener('click', async () => {
    const url = $('set-sync-url').value.trim().replace(/\/+$/, '');
    const key = $('set-sync-key').value.trim();
    const out = $('test-sync-result');
    if (!url || !key) { out.textContent = 'Enter both URL and API key.'; return; }
    if (url.startsWith('http://') && location.protocol === 'https:') {
      out.textContent = 'HTTPS required (browsers block http:// from https://).';
      return;
    }
    out.textContent = 'Testing…';
    try {
      const resp = await fetch(`${url}/list?since=0`, { headers: { 'X-API-Key': key } });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      out.textContent = `Connected ✓ (${(data.files || []).length} files)`;
      out.style.color = 'var(--green)';
    } catch (e) {
      out.textContent = `Failed: ${e.message}`;
      out.style.color = 'var(--red)';
    }
  });

  $('btn-save-settings').addEventListener('click', () => {
    const keys = $('set-gemini-keys').value.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    const url = $('set-sync-url').value.trim().replace(/\/+$/, '');
    if (url && url.startsWith('http://') && location.protocol === 'https:') {
      return toast('Sync URL must start with https:// on GitHub Pages.', 'err');
    }
    state.settings = {
      geminiKeys: [...new Set(keys)],
      syncUrl: url,
      syncKey: $('set-sync-key').value.trim(),
    };
    saveJson(LS.settings, state.settings);
    closeModal('modal-settings');
    toast('Settings saved locally ✓', 'ok');
    if (hasSync()) syncPullAll(false);
  });

  $('btn-clear-keys').addEventListener('click', () => {
    if (!confirm('Remove all saved Gemini & Sync keys from this browser?')) return;
    state.settings = { geminiKeys: [], syncUrl: '', syncKey: '' };
    saveJson(LS.settings, state.settings);
    $('set-gemini-keys').value = '';
    $('set-sync-url').value = '';
    $('set-sync-key').value = '';
    setSyncBadge('Not connected', '');
    toast('Keys cleared from browser ✓', 'ok');
  });

  // Initial render & auto-sync if configured
  renderSidebar();
  if (hasSync()) syncPullAll(true);
})();
