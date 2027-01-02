// TinyASR Offline ASR Engine for AI Recorder Companion (Desktop)
// Replaces heavy Whisper-Large-v3 ONNX with quantized INT4 Zipformer (~37 MiB gz, ~45x realtime on M1).
// Downloads only the model pack needed for the selected language on first use and caches it permanently.
const path = require('path');
const fs = require('fs');
const os = require('os');
const https = require('https');
const zlib = require('zlib');
const { execFile } = require('child_process');
const { resolveFfmpeg } = require('./voice-analyzer.js');

const MODELS_CACHE_DIR = path.join(os.homedir(), '.ai-recorder', 'tinyasr-models');
const MODELS_JSON_URL = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models.json';
const VAD_URL = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/silero_vad.onnx.gz';
const TPAR_URL = 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/tinypar.tpar.gz';
const TINYASR_VERSION = 10;

// Fallback direct mapping when offline before models.json has been fetched
const KNOWN_PACKS = {
  ml: 'ta-te-kn-ml.tzf.gz',
  ta: 'ta-te-kn-ml.tzf.gz',
  te: 'ta-te-kn-ml.tzf.gz',
  kn: 'ta-te-kn-ml.tzf.gz',
  hi: 'hi-mr-ur.tzf.gz',
  mr: 'hi-mr-ur.tzf.gz',
  ur: 'hi-mr-ur.tzf.gz',
  bn: 'gu-bn-pa-si-or-as.tzf.gz',
  gu: 'gu-bn-pa-si-or-as.tzf.gz',
  pa: 'gu-bn-pa-si-or-as.tzf.gz',
  en: 'en-ru-uk.tzf.gz',
  ru: 'en-ru-uk.tzf.gz',
  fr: 'fr-de.tzf.gz',
  de: 'fr-de.tzf.gz',
  es: 'es-pt-it.tzf.gz',
  pt: 'es-pt-it.tzf.gz',
  it: 'es-pt-it.tzf.gz',
  ja: 'ja.tzf.gz',
  ko: 'ko.tzf.gz',
  zh: 'zh.tzf.gz',
  ar: 'ar.tzf.gz',
};

function resolveCliBinary() {
  const exe = process.platform === 'win32' ? 'tinyasr-cli.exe' : 'tinyasr-cli';
  const candidates = [
    path.join(__dirname, 'bin', exe),
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'bin', exe),
    path.join(process.resourcesPath || '', 'bin', exe),
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return null;
}

function downloadFile(url, destPath, onProgress) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'AI-Recorder/1.1.9' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        const nextUrl = res.headers.location.startsWith('http')
          ? res.headers.location
          : new URL(res.headers.location, url).href;
        return downloadFile(nextUrl, destPath, onProgress).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} downloading ${path.basename(url)}`));
      }
      const total = parseInt(res.headers['content-length'] || '0', 10);
      let got = 0;
      const tmp = destPath + '.tmp';
      const out = fs.createWriteStream(tmp);
      res.on('data', (chunk) => {
        got += chunk.length;
        if (total > 0 && onProgress) {
          onProgress(Math.round((got / total) * 100), got, total);
        }
      });
      res.pipe(out);
      out.on('finish', () => {
        out.close(() => {
          fs.renameSync(tmp, destPath);
          resolve(destPath);
        });
      });
      out.on('error', (err) => {
        try { fs.unlinkSync(tmp); } catch {}
        reject(err);
      });
    });
    req.on('error', reject);
  });
}

async function downloadAndGunzip(url, destPath, label, onProgress) {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 1024) return destPath;
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const gzTmp = destPath + '.gz.tmp';
  await downloadFile(url, gzTmp, (pct) => {
    onProgress?.(`Downloading ${label}… ${pct}%`);
  });
  onProgress?.(`Unpacking ${label}…`);
  await new Promise((resolve, reject) => {
    const outTmp = destPath + '.tmp';
    const inp = fs.createReadStream(gzTmp);
    const out = fs.createWriteStream(outTmp);
    const gz = zlib.createGunzip();
    inp.pipe(gz).pipe(out);
    out.on('finish', () => {
      out.close(() => {
        try { fs.unlinkSync(gzTmp); } catch {}
        fs.renameSync(outTmp, destPath);
        resolve(destPath);
      });
    });
    gz.on('error', reject);
    out.on('error', reject);
  });
  return destPath;
}

async function resolveModelUrl(langCode) {
  const code = String(langCode || 'ml').toLowerCase().split(/[-_]/)[0];
  try {
    const manifestPath = path.join(MODELS_CACHE_DIR, 'models.json');
    let manifest = null;
    if (fs.existsSync(manifestPath) && Date.now() - fs.statSync(manifestPath).mtimeMs < 86400 * 1000) {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    } else {
      await downloadFile(MODELS_JSON_URL, manifestPath);
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    }
    if (Array.isArray(manifest)) {
      let best = null;
      for (const e of manifest) {
        if (!e || e.version > TINYASR_VERSION || !Array.isArray(e.languages)) continue;
        const match = e.languages.some((l) => String(l).toLowerCase().split(/[-_]/)[0] === code);
        if (match && (!best || e.version > best.version)) best = e;
      }
      if (best && best.model) return { url: best.model, filename: path.basename(best.model).replace(/\.gz$/, '') };
    }
  } catch { /* fall back to known packs */ }
  const packGz = KNOWN_PACKS[code] || KNOWN_PACKS.ml;
  return {
    url: `https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/${packGz}`,
    filename: packGz.replace(/\.gz$/, ''),
  };
}

async function ensureModels(langCode, onProgress) {
  fs.mkdirSync(MODELS_CACHE_DIR, { recursive: true });
  const code = String(langCode || 'ml').toLowerCase().split(/[-_]/)[0];

  // Check if a known pack already exists locally before hitting the network
  const localPack = KNOWN_PACKS[code] ? KNOWN_PACKS[code].replace(/\.gz$/, '') : null;
  let modelPath = localPack ? path.join(MODELS_CACHE_DIR, localPack) : null;
  if (!modelPath || !fs.existsSync(modelPath)) {
    const info = await resolveModelUrl(code);
    modelPath = path.join(MODELS_CACHE_DIR, info.filename);
    await downloadAndGunzip(info.url, modelPath, `TinyASR (${code})`, onProgress);
  }

  const vadPath = path.join(MODELS_CACHE_DIR, 'silero_vad.onnx');
  if (!fs.existsSync(vadPath)) {
    await downloadAndGunzip(VAD_URL, vadPath, 'Silero VAD', onProgress);
  }

  const tparPath = path.join(MODELS_CACHE_DIR, 'tinypar.tpar');
  if (!fs.existsSync(tparPath)) {
    try {
      await downloadAndGunzip(TPAR_URL, tparPath, 'tinypar', onProgress);
    } catch { /* optional */ }
  }

  return {
    modelPath,
    vadPath,
    tparPath: fs.existsSync(tparPath) ? tparPath : '',
    lang: code,
  };
}

// Reconstruct readable paragraphs + grouped timestamped segments from TinyASR word JSON
function parseTinyAsrJson(rawJson, speakerLabel = 'വ്യക്തി 1') {
  const chunks = JSON.parse(rawJson || '[]');
  const words = [];
  for (const ch of chunks) {
    if (Array.isArray(ch)) words.push(...ch);
    else if (ch && typeof ch === 'object') words.push(ch);
  }

  const textParts = [];
  const segments = [];
  let segWords = [];
  let segStart = null;
  let segEnd = 0;

  const flushSeg = () => {
    if (!segWords.length) return;
    const t = segWords.join('').trim();
    if (t) {
      segments.push({
        start: Number((segStart || 0).toFixed(2)),
        end: Number(segEnd.toFixed(2)),
        speaker: speakerLabel,
        text: t,
      });
    }
    segWords = [];
    segStart = null;
    segEnd = 0;
  };

  for (const w of words) {
    const txt = String(w.text || '');
    const join = !!w.join;
    if (txt === '\n' || txt === '\n\n') {
      textParts.push(txt);
      flushSeg();
      continue;
    }
    if (!txt) continue;

    if (textParts.length && !textParts[textParts.length - 1].endsWith('\n') && !join) {
      textParts.push(' ');
    }
    textParts.push(txt);

    if (segWords.length && !join) segWords.push(' ');
    segWords.push(txt);
    if (typeof w.start === 'number' && segStart === null) segStart = w.start;
    if (typeof w.end === 'number' && w.end > segEnd) segEnd = w.end;

    // Split natural sentence blocks when segment gets long (~18+ words and ends sentence)
    if ((/[.?!।]$/.test(txt) && segWords.length >= 16) || segWords.length >= 52) {
      flushSeg();
    }
  }
  flushSeg();

  return {
    text: textParts.join('').replace(/\n{3,}/g, '\n\n').trim(),
    segments,
    wordCount: words.filter((w) => w.text && w.text.trim() && w.text !== '\n' && w.text !== '\n\n').length,
  };
}

async function runTinyAsr(audioPath, { langCode = 'ml', contextTitle = '', speakerLabel = 'വ്യക്തി 1', beam = 4, onProgress } = {}) {
  const cli = resolveCliBinary();
  if (!cli) {
    throw new Error('TinyASR binary not bundled on this platform yet (expected desktop/bin/tinyasr-cli).');
  }

  const models = await ensureModels(langCode, onProgress);
  const ffmpeg = resolveFfmpeg();
  const base = path.basename(audioPath).replace(/\.[^.]+$/, '');
  const tmpPcm = path.join(os.tmpdir(), `air_tinyasr_${Date.now()}_${Math.random().toString(36).slice(2)}.f32`);
  const tmpJson = path.join(os.tmpdir(), `air_tinyasr_${Date.now()}_${Math.random().toString(36).slice(2)}.json`);

  try {
    // Raw 16kHz mono float32 PCM — no aggressive denoising (benchmark proved raw outperforms denoised on TinyASR)
    onProgress?.('Preparing audio for TinyASR (16kHz mono)…');
    await new Promise((resolve, reject) => {
      execFile(
        ffmpeg,
        ['-y', '-i', audioPath, '-ar', '16000', '-ac', '1', '-f', 'f32le', tmpPcm],
        { timeout: 300000, maxBuffer: 16 * 1024 * 1024 },
        (err) => (err ? reject(new Error(`ffmpeg convert failed: ${err.message}`)) : resolve())
      );
    });

    const threads = String(Math.max(1, Math.min(4, os.cpus().length)));
    onProgress?.(`Transcribing offline with TinyASR (${models.lang}, ~45× realtime)…`);
    await new Promise((resolve, reject) => {
      const child = execFile(
        cli,
        [models.modelPath, models.vadPath, models.tparPath, tmpPcm, tmpJson, models.lang, String(beam), threads, String(contextTitle || base)],
        { timeout: 1800000, maxBuffer: 16 * 1024 * 1024 },
        (err, _stdout, stderr) => {
          if (err) return reject(new Error(`TinyASR failed: ${err.message}\n${String(stderr || '').slice(-300)}`));
          resolve(stderr);
        }
      );
      if (child.stderr) {
        child.stderr.on('data', (chunk) => {
          const line = String(chunk);
          const m = line.match(/PROGRESS\s+(\d+)/);
          if (m) onProgress?.(`Transcribing offline with TinyASR… ${m[1]}%`);
        });
      }
    });

    const rawJson = fs.readFileSync(tmpJson, 'utf-8');
    return parseTinyAsrJson(rawJson, speakerLabel);
  } finally {
    try { fs.unlinkSync(tmpPcm); } catch {}
    try { fs.unlinkSync(tmpJson); } catch {}
  }
}

module.exports = { runTinyAsr, ensureModels, resolveCliBinary, parseTinyAsrJson, MODELS_CACHE_DIR };
