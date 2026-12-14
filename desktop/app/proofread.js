const root = document.getElementById('root');
let state = {
    session: null,
    segments: [],
    audioPath: null,
    enhancedAudioPath: null,
    liveDraftText: '',
    offlineAsrText: '',
    glossary: [],
    activeSegmentIdx: -1,
    isPlaying: false,
    audioEl: null,
};

async function loadSession(sessionId) {
    // Load session from local files
    const dirs = await window.air.dirs();
    const sessionDir = path.join(dirs.transcripts, sessionId);
    // Load all layer files
    // ... loaded by main process
}

function initUI() {
    root.innerHTML = `
    <div class="topbar">
        <div class="logo"><b>AI</b> Recorder — Proofread</div>
        <div style="margin-left:auto;display:flex;gap:8px;">
            <button class="btn" id="btn-cross-validate">✨ Cross-Validate with Gemini</button>
            <button class="btn green" id="btn-export">Export</button>
            <button class="btn" id="btn-close">Close</button>
        </div>
    </div>
    <div class="proofread-layout">
        <div class="pr-main">
            <div class="waveform-container">
                <canvas class="waveform-canvas" id="waveform" height="60"></canvas>
            </div>
            <div class="pr-toolbar">
                <button class="btn" id="btn-play">▶ Play</button>
                <span class="pr-timer" id="timer">0:00</span>
                <span style="font-size:11px;color:var(--text-secondary)">
                    Ctrl+Space play/pause · Ctrl+← rewind 3s · Ctrl+Enter mark verified
                </span>
                <span style="margin-left:auto" id="status-text"></span>
            </div>
            <div class="segment-list" id="segment-list"></div>
        </div>
        <div class="pr-glossary">
            <h3>📖 Biography Glossary</h3>
            <div id="glossary-list"></div>
            <div class="glossary-add">
                <input type="text" id="gl-ml" placeholder="മലയാളം">
                <input type="text" id="gl-en" placeholder="English">
                <button class="btn small" id="gl-add">+</button>
            </div>
        </div>
    </div>`;

    document.getElementById('btn-close').onclick = () => window.close();
    document.getElementById('btn-play').onclick = togglePlay;
    document.getElementById('btn-cross-validate').onclick = doCrossValidate;
    document.getElementById('btn-export').onclick = doExport;
    document.getElementById('gl-add').onclick = addGlossaryTerm;
}

// ---------- Audio player ----------
function togglePlay() {
    if (!state.audioEl) return;
    if (state.isPlaying) {
        state.audioEl.pause();
        state.isPlaying = false;
        document.getElementById('btn-play').textContent = '▶ Play';
    } else {
        state.audioEl.play();
        state.isPlaying = true;
        document.getElementById('btn-play').textContent = '⏸ Pause';
    }
}

function seekTo(ms) {
    if (!state.audioEl) return;
    state.audioEl.currentTime = ms / 1000;
    if (!state.isPlaying) togglePlay();
}

function setupAudio(audioPath) {
    state.audioEl = new Audio(audioPath);
    state.audioEl.addEventListener('timeupdate', () => {
        const ms = state.audioEl.currentTime * 1000;
        document.getElementById('timer').textContent = formatTime(ms);
        highlightActiveSegment(ms);
        drawWaveformProgress(ms);
    });
    state.audioEl.addEventListener('ended', () => {
        state.isPlaying = false;
        document.getElementById('btn-play').textContent = '▶ Play';
    });
}

function formatTime(ms) {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function highlightActiveSegment(ms) {
    for (let i = 0; i < state.segments.length; i++) {
        const seg = state.segments[i];
        const el = document.getElementById(`seg-${i}`);
        if (!el) continue;
        if (ms >= seg.start_ms && ms < seg.end_ms) {
            el.classList.add('active');
            state.activeSegmentIdx = i;
            // Auto-scroll
            el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else {
            el.classList.remove('active');
        }
    }
}

// ---------- Waveform ----------
function drawWaveform(samples, totalMs) {
    const canvas = document.getElementById('waveform');
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.offsetWidth * 2; // for retina
    const w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#141417';
    ctx.fillRect(0, 0, w, h);

    // Draw waveform bars
    const barWidth = 3;
    const gap = 1;
    const numBars = Math.floor(w / (barWidth + gap));
    const samplesPerBar = Math.floor(samples.length / numBars);
    ctx.fillStyle = '#8B5CF6';
    for (let i = 0; i < numBars; i++) {
        let max = 0;
        for (let j = 0; j < samplesPerBar; j++) {
            const idx = i * samplesPerBar + j;
            if (idx < samples.length) max = Math.max(max, Math.abs(samples[idx]));
        }
        const barH = Math.max(2, (max / 32768) * h * 0.9);
        const x = i * (barWidth + gap);
        ctx.fillRect(x, (h - barH) / 2, barWidth, barH);
    }
    state.waveformData = samples;
    state.waveformTotalMs = totalMs;
}

function drawWaveformProgress(ms) {
    if (!state.waveformData) return;
    const canvas = document.getElementById('waveform');
    const ctx = canvas.getContext('2d');
    // Redraw base
    drawWaveform(state.waveformData, state.waveformTotalMs);
    // Draw progress line
    const pct = ms / state.waveformTotalMs;
    const x = pct * canvas.width;
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
}

// ---------- Segments ----------
function renderSegments() {
    const list = document.getElementById('segment-list');
    list.innerHTML = '';
    for (let i = 0; i < state.segments.length; i++) {
        const seg = state.segments[i];
        const el = document.createElement('div');
        el.className = 'segment-card';
        el.id = `seg-${i}`;
        const confClass = seg.confidence || 'high';
        el.innerHTML = `
            <div class="seg-header">
                <span class="seg-speaker">${escapeHtml(seg.speaker || 'Unknown')}</span>
                <span style="display:flex;gap:8px;align-items:center;">
                    <span class="confidence-badge ${confClass}">${confClass}</span>
                    <span class="seg-time" data-start="${seg.start_ms}" data-end="${seg.end_ms}">
                        ${formatTime(seg.start_ms)} - ${formatTime(seg.end_ms)}
                    </span>
                </span>
            </div>
            <div class="seg-text" contenteditable="true" data-idx="${i}">${escapeHtml(seg.final_malayalam_text || '')}</div>
            <div class="diff-popover" id="diff-${i}">
                ${seg.live_draft_text ? `
                    <div class="diff-label">📱 Android Live Draft:</div>
                    <div class="diff-value live">${escapeHtml(seg.live_draft_text)}</div>
                    <button class="use-btn" onclick="useText(${i}, 'live')">Use Live</button>` : ''}
                ${seg.local_asr_text ? `
                    <div class="diff-label">💻 Offline ASR:</div>
                    <div class="diff-value offline">${escapeHtml(seg.local_asr_text)}</div>
                    <button class="use-btn" onclick="useText(${i}, 'offline')">Use Offline</button>` : ''}
                ${seg.final_malayalam_text ? `
                    <div class="diff-label">✨ Gemini Suggested:</div>
                    <div class="diff-value gemini">${escapeHtml(seg.final_malayalam_text)}</div>
                    <button class="use-btn" onclick="useText(${i}, 'gemini')">Use Gemini</button>` : ''}
                ${seg.flag_reason ? `<div class="diff-label">⚠ Flag: ${escapeHtml(seg.flag_reason)}</div>` : ''}
            </div>`;

        // Click to play at segment start
        el.querySelector('.seg-time').onclick = () => seekTo(seg.start_ms);
        // Double-click text to toggle diff popover
        el.querySelector('.seg-text').ondblclick = () => {
            const pop = document.getElementById(`diff-${i}`);
            pop.classList.toggle('visible');
        };
        // Save edits
        el.querySelector('.seg-text').addEventListener('blur', (e) => {
            state.segments[i].final_malayalam_text = e.target.textContent;
            saveSegmentEdit(i);
        });
        // Click on card (not on editable) seeks to start
        el.onclick = (e) => {
            if (e.target === el || e.target.classList.contains('seg-header')) {
                seekTo(seg.start_ms);
            }
        };
        list.appendChild(el);
    }
}

window.useText = function(idx, source) {
    const seg = state.segments[idx];
    if (source === 'live') seg.final_malayalam_text = seg.live_draft_text;
    else if (source === 'offline') seg.final_malayalam_text = seg.local_asr_text;
    // gemini is already the default
    const el = document.querySelector(`#seg-${idx} .seg-text`);
    if (el) el.textContent = seg.final_malayalam_text;
    saveSegmentEdit(idx);
    document.getElementById(`diff-${idx}`).classList.remove('visible');
};

async function saveSegmentEdit(idx) {
    // Auto-save to local file + push to cloud
    const text = state.segments.map(s => `**${s.speaker}:** ${s.final_malayalam_text}`).join('\n\n');
    if (state.sessionSavePath) {
        await window.air.writeText(state.sessionSavePath, text);
    }
}

// ---------- Cross-validation ----------
async function doCrossValidate() {
    const btn = document.getElementById('btn-cross-validate');
    const status = document.getElementById('status-text');
    btn.disabled = true;
    btn.textContent = '⏳ Cross-validating…';

    try {
        const result = await window.air.crossValidate(
            state.enhancedAudioPath,
            state.liveDraftText,
            state.offlineAsrText,
            state.glossary,
            (msg) => { status.textContent = msg; }
        );
        if (result.validated_segments) {
            state.segments = result.validated_segments;
            renderSegments();
            status.textContent = `✓ ${result.validated_segments.length} segments validated`;
            toast(`Cross-validation complete ✓`, 'green');
        }
    } catch (e) {
        status.textContent = `✗ ${e.message || e}`;
        toast(`Cross-validation failed: ${e.message || e}`, 'red');
    }
    btn.disabled = false;
    btn.textContent = '✨ Cross-Validate with Gemini';
}

async function doExport() {
    const title = state.session?.title || 'Transcript';
    const text = state.segments.map(s => `**${s.speaker}:** ${s.final_malayalam_text}`).join('\n\n');
    const res = await window.air.exportDocxPdf({ title, text, srcPath: state.sessionSavePath });
    if (res.ok) toast(`Exported: ${title}.docx + .pdf`, 'green');
    else toast('Export failed: ' + res.error, 'red');
}

// ---------- Glossary ----------
async function loadGlossary() {
    state.glossary = await window.air.getGlossary();
    renderGlossary();
}

function renderGlossary() {
    const list = document.getElementById('glossary-list');
    list.innerHTML = '';
    for (const term of state.glossary) {
        const el = document.createElement('div');
        el.className = 'glossary-item';
        el.innerHTML = `
            <div><div class="ml">${escapeHtml(term.term_ml)}</div>
            <div class="en">${escapeHtml(term.term_en || '')}</div></div>
            <span class="cat">${term.category}</span>`;
        list.appendChild(el);
    }
}

async function addGlossaryTerm() {
    const ml = document.getElementById('gl-ml').value.trim();
    const en = document.getElementById('gl-en').value.trim();
    if (!ml) return;
    await window.air.addGlossaryTerm({ term_ml: ml, term_en: en, category: 'person' });
    document.getElementById('gl-ml').value = '';
    document.getElementById('gl-en').value = '';
    await loadGlossary();
    toast('Glossary term added ✓', 'green');
}

// ---------- Helpers ----------
function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function toast(msg, kind = '') {
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3600);
}

// ---------- Boot ----------
initUI();
loadGlossary();

// Receive session data from main process
window.air.onProofreadSession((_, data) => {
    state.session = data.session;
    state.segments = data.segments || [];
    state.audioPath = data.audioPath;
    state.enhancedAudioPath = data.enhancedAudioPath;
    state.liveDraftText = data.liveDraftText;
    state.offlineAsrText = data.offlineAsrText;
    state.sessionSavePath = data.savePath;

    renderSegments();
    if (data.audioPath) {
        setupAudio(data.audioPath);
        // Load waveform samples
        window.air.getWaveformData(data.audioPath).then(samples => {
            if (samples && samples.length) {
                drawWaveform(new Float32Array(samples), data.session?.durationMs || 0);
            }
        });
    }
});
