// Gemini transcription client for the Companion app (mirrors the phone app logic)
const https = require('https');
const fs = require('fs');
const path = require('path');
const { StringDecoder } = require('string_decoder');

const DEFAULT_GEMINI_API_KEY = '';
// Ordered fastest/best for Malayalam audio transcription on standard generateContent quota
const MODELS = ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-2.5-flash', 'gemini-3-flash-preview', 'gemini-flash-latest'];

const exhaustedUntil = new Map(); // apiKey -> timestampMs

function getKeyPool(keyOverrides) {
  const list = [];
  if (Array.isArray(keyOverrides)) {
    for (const k of keyOverrides) {
      if (typeof k === 'string' && k.trim()) list.push(k.trim());
    }
  } else if (typeof keyOverrides === 'string' && keyOverrides.trim()) {
    list.push(keyOverrides.trim());
  }
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    list.push(process.env.GEMINI_API_KEY.trim());
  }
  list.push(DEFAULT_GEMINI_API_KEY);
  const unique = [...new Set(list)];
  const now = Date.now();
  const healthy = unique.filter(k => (exhaustedUntil.get(k) || 0) <= now);
  return healthy.length ? healthy : unique;
}

function markKeyExhausted(apiKey, errMsg = '') {
  const isQuota = /429|403|quota|rate|limit|exhausted|billing|key/i.test(String(errMsg));
  if (isQuota) {
    exhaustedUntil.set(apiKey, Date.now() + 65000);
  }
}

function mimeFor(ext) {
  switch (ext.toLowerCase()) {
    case 'm4a': case 'mp4': case 'aac': return 'audio/mp4';
    case 'wav': return 'audio/x-wav';
    case 'ogg': return 'audio/ogg';
    default: return 'audio/mpeg';
  }
}

function uploadFileSimple(filePath, apiKey) {
  return new Promise((resolve, reject) => {
    const fileSize = fs.statSync(filePath).size;
    const mime = mimeFor(path.extname(filePath).slice(1));
    const meta = JSON.stringify({ file: { display_name: path.basename(filePath) } });

    const r1 = https.request(
      `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'X-Goog-Upload-Protocol': 'resumable',
          'X-Goog-Upload-Command': 'start',
          'X-Goog-Upload-Header-Content-Length': String(fileSize),
          'X-Goog-Upload-Header-Content-Type': mime,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(meta),
        },
        timeout: 30000,
      },
      (res) => {
        const uploadUrl = res.headers['x-goog-upload-url'];
        res.resume();
        if (!uploadUrl) return reject(new Error('upload init failed: no url'));
        const r2 = https.request(uploadUrl, {
          method: 'POST',
          headers: {
            'Content-Length': fileSize,
            'X-Goog-Upload-Offset': '0',
            'X-Goog-Upload-Command': 'upload, finalize',
          },
          timeout: 600000,
        }, (res2) => {
          const chunks = [];
          res2.on('data', c => chunks.push(c));
          res2.on('end', () => {
            try {
              const json = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
              if (json.file) resolve({ name: json.file.name, uri: json.file.uri, mime });
              else reject(new Error('upload finalize failed'));
            } catch (e) { reject(e); }
          });
        });
        r2.on('error', reject);
        r2.on('timeout', () => { r2.destroy(); reject(new Error('upload timeout')); });
        fs.createReadStream(filePath).pipe(r2);
      }
    );
    r1.on('error', reject);
    r1.on('timeout', () => { r1.destroy(); reject(new Error('init timeout')); });
    r1.end(meta);
  });
}

function buildPrompt(isContinuation, previousTail, lang = null) {
  const langName = lang?.name || 'Malayalam';
  const speaker = lang?.speaker || 'വ്യക്തി';
  const scriptRule = lang?.scriptRule || `Use standard ${langName} punctuation and spelling.`;
  if (isContinuation) {
    return `The transcript so far ended right at these lines:\n---\n${previousTail}\n---\n\nContinue transcribing the REMAINDER of this audio verbatim in ${langName} from immediately after those lines all the way to the very end of the recording.\nStrict Rules:\n1. Do NOT repeat the lines above, nor repeat any title/heading/subtitle.\n2. Start immediately with the very next spoken dialogue in [MM:SS] **${speaker} 1:** / [MM:SS] **${speaker} 2:** format.\n3. Transcribe every remaining word without summarizing or skipping.\n4. ${scriptRule}`;
  }
  return `You are an expert ${langName} transcriber. Transcribe the ENTIRE interview recording verbatim into ${langName} from the first second to the very last second.
Strict Rules:
1. Transcribe the complete discussion word-for-word without skipping, summarizing, or shortening anything.
2. Identify speakers consistently as '${speaker} 1:', '${speaker} 2:' (or specific names if introduced in the conversation).
3. Start the document with:
   # [A short descriptive heading in ${langName} reflecting the discussion topic]
   <u>[A one-line subtitle in ${langName} describing the context of the conversation]</u>
4. Format EVERY dialogue turn on its own paragraph starting with its exact audio timestamp [MM:SS] (or [HH:MM:SS] if over 1 hour) followed by bold speaker label:
   [00:00] **${speaker} 1:** [Text in ${langName}]
   [00:14] **${speaker} 2:** [Text in ${langName}]
5. Capture laughter or pauses parenthetically in ${langName}.
6. ${scriptRule}`;
}

function parseTimestampSec(ts) {
  const parts = ts.split(':').map(Number);
  if (parts.some(isNaN)) return -1;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return -1;
}

function extractSegmentsAndCleanText(rawText, lang = null) {
  const lines = String(rawText || '').split('\n');
  const cleanLines = [];
  const segments = [];
  let lastSpeaker = `${lang?.speaker || 'വ്യക്തി'} 1`;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      cleanLines.push('');
      continue;
    }
    if (line.startsWith('#') || line.startsWith('<u>')) {
      cleanLines.push(line);
      continue;
    }
    // Match optional [MM:SS] or [HH:MM:SS] prefix before speaker or text
    const tsMatch = /^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.*)$/.exec(line);
    const startSec = tsMatch ? parseTimestampSec(tsMatch[1]) : -1;
    const body = tsMatch ? tsMatch[2].trim() : line;

    const boldMatch = /^\*\*(.+?):\*\*\s*(.*)$/.exec(body);
    let speaker = lastSpeaker;
    let text = body;
    if (boldMatch) {
      speaker = boldMatch[1].trim();
      text = boldMatch[2].trim();
      lastSpeaker = speaker;
      cleanLines.push(`**${speaker}:** ${text}`);
    } else {
      cleanLines.push(body);
    }

    if (text) {
      segments.push({
        start: startSec >= 0 ? startSec : null,
        end: null,
        speaker,
        text,
      });
    }
  }

  // Fill in end times for any timestamped segments
  const hasAnyTs = segments.some(s => typeof s.start === 'number' && s.start >= 0);
  if (hasAnyTs) {
    for (let i = 0; i < segments.length; i++) {
      if (segments[i].start == null) {
        segments[i].start = i > 0 ? segments[i - 1].start : 0;
      }
      if (i < segments.length - 1 && segments[i + 1].start != null) {
        segments[i].end = Math.max(segments[i].start + 1, segments[i + 1].start);
      } else {
        segments[i].end = segments[i].start + 5;
      }
    }
  }

  const cleanText = cleanLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return {
    text: cleanText,
    segments: hasAnyTs ? segments : [],
  };
}

function streamTranscribe(uploaded, prompt, onProgress, apiKey) {
  return new Promise((resolve, reject) => {
    let lastError = null;

    const tryModel = (modelIdx) => {
      if (modelIdx >= MODELS.length) {
        return reject(lastError || new Error('All models failed'));
      }
      const model = MODELS[modelIdx];
      const body = JSON.stringify({
        contents: [{ parts: [
          { file_data: { mime_type: uploaded.mime, file_uri: uploaded.uri } },
          { text: prompt },
        ]}],
        generationConfig: { maxOutputTokens: 65536 },
      });

      const req = https.request(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          timeout: 180000,
        },
        (res) => {
          if (res.statusCode !== 200) {
            const chunks = [];
            res.on('data', c => chunks.push(c));
            res.on('end', () => {
              const errText = Buffer.concat(chunks).toString('utf-8').slice(0, 200);
              onProgress(`⚠ ${model} unavailable (HTTP ${res.statusCode}). Trying next model…`);
              lastError = new Error(`${model}: HTTP ${res.statusCode} ${errText}`);
              setTimeout(() => tryModel(modelIdx + 1), 1500);
            });
            return;
          }
          onProgress(`Connected to ${model}. Transcribing…`);
          const fullText = [];
          let finishReason = 'STOP';
          const decoder = new StringDecoder('utf8');
          let buffer = '';
          const processLine = (line) => {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data: ')) return;
            try {
              const json = JSON.parse(trimmed.slice(6));
              const cand = json.candidates && json.candidates[0];
              if (cand && cand.finishReason) finishReason = cand.finishReason;
              const parts = cand && cand.content && cand.content.parts;
              if (parts) {
                for (const p of parts) {
                  if (p.text) {
                    fullText.push(p.text);
                    const wc = fullText.join('').split(/\s+/).length;
                    onProgress(`Transcribing… ${wc} words`);
                  }
                }
              }
            } catch {}
          };
          res.on('data', (chunk) => {
            buffer += decoder.write(chunk);
            const lines = buffer.split('\n');
            buffer = lines.pop(); // keep incomplete last line
            for (const line of lines) processLine(line);
          });
          res.on('end', () => {
            buffer += decoder.end();
            if (buffer.trim()) processLine(buffer);
            const text = fullText.join('');
            if (text.trim()) {
              resolve({ text, finishReason });
            } else {
              lastError = new Error(`${model}: empty stream`);
              setTimeout(() => tryModel(modelIdx + 1), 1500);
            }
          });
          res.on('error', (e) => {
            lastError = e;
            setTimeout(() => tryModel(modelIdx + 1), 1500);
          });
        }
      );
      req.on('error', (e) => {
        lastError = e;
        onProgress(`⚠ ${model} failed: ${e.message}. Retrying…`);
        setTimeout(() => tryModel(modelIdx + 1), 2000);
      });
      req.on('timeout', () => { req.destroy(); lastError = new Error('timeout'); setTimeout(() => tryModel(modelIdx + 1), 1000); });
      req.write(body);
      req.end();
    };

    tryModel(0);
  });
}

async function transcribe(audioPath, onProgress, keyOverrides, lang = null) {
  const keys = getKeyPool(keyOverrides);
  let fullRaw = '';
  let finish = 'MAX_TOKENS';
  let pass = 0;
  let lastError = null;

  for (let kIdx = 0; kIdx < keys.length; kIdx++) {
    const apiKey = keys[kIdx];
    const keyTag = keys.length > 1 ? ` [Key ${kIdx + 1}/${keys.length}]` : '';
    let uploaded = null;
    try {
      onProgress(`Uploading audio to Gemini${keyTag}…`);
      uploaded = await uploadFileSimple(audioPath, apiKey);
      onProgress(`Audio uploaded${keyTag}. Transcribing…`);

      while (pass <= 5) {
        const isCont = pass > 0 && fullRaw.length > 0;
        if (isCont) onProgress(`Continuing (pass ${pass})${keyTag}…`);
        const prompt = isCont ? buildPrompt(true, fullRaw.slice(-800), lang) : buildPrompt(false, '', lang);
        const res = await streamTranscribe(uploaded, prompt, onProgress, apiKey);
        if (res.text.trim()) {
          fullRaw += (fullRaw ? '\n\n' : '') + res.text.trim();
        }
        finish = res.finishReason;
        pass++;
        if (finish !== 'MAX_TOKENS' || !res.text.trim()) break;
      }

      // Cleanup uploaded file
      try {
        https.request(`https://generativelanguage.googleapis.com/v1beta/${uploaded.name}?key=${apiKey}`, { method: 'DELETE' }).end();
      } catch {}

      if (fullRaw.trim()) {
        const parsed = extractSegmentsAndCleanText(fullRaw, lang);
        return { text: parsed.text, segments: parsed.segments };
      }
    } catch (err) {
      lastError = err;
      markKeyExhausted(apiKey, err.message);
      if (uploaded) {
        try {
          https.request(`https://generativelanguage.googleapis.com/v1beta/${uploaded.name}?key=${apiKey}`, { method: 'DELETE' }).end();
        } catch {}
      }
      if (kIdx < keys.length - 1) {
        onProgress(`⚠ Key ${kIdx + 1} limit/error (${err.message}). Switching to Key ${kIdx + 2}…`);
      }
    }
  }

  if (fullRaw.trim()) {
    const parsed = extractSegmentsAndCleanText(fullRaw);
    return { text: parsed.text, segments: parsed.segments };
  }
  throw lastError || new Error('All Gemini API keys failed');
}

// Fast inline audio dictation for short mic clips (multi-language)
async function dictate(audioBase64, mimeType, glossaryTerms = [], contextTail = '', keyOverrides, lang = null) {
  const keys = getKeyPool(keyOverrides);
  const langName = lang?.name || 'Malayalam';
  const kbHint = lang?.kbLabel || 'mixed English';
  const scriptRule = lang?.scriptRule || `Use proper ${langName} punctuation.`;
  const glossaryBlock = glossaryTerms && glossaryTerms.length
    ? `\nKnown names/terms (use exact ${langName} spelling if spoken):\n` +
      glossaryTerms.slice(0, 40).map(t => `- ${t.term_ml}${t.term_en ? ` (${t.term_en})` : ''}`).join('\n')
    : '';
  const contextBlock = contextTail && contextTail.trim()
    ? `\nText immediately before cursor (for context only, DO NOT repeat it):\n"${contextTail.trim()}"\n`
    : '';

  const prompt = `You are a fast, accurate ${langName} voice keyboard (like Gboard Voice Typing).
Transcribe the spoken audio into natural ${langName} script.
Rules:
1. Output ONLY the newly spoken words—no explanations, no markdown, no speaker labels, no quotes.
2. If the speaker mixes common English words or technical/proper nouns (${kbHint}), write them naturally as ${langName} speakers expect (keep clear English acronyms/terms like PDF, AI, Zoom, 5 PM, or write in ${langName} script when appropriate).
3. ${scriptRule}
4. If the audio is silent or unintelligible, return an empty string.${glossaryBlock}${contextBlock}`;

  const dictateModels = ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-2.5-flash'];
  let lastError = null;
  for (const apiKey of keys) {
    for (const model of dictateModels) {
      try {
        const body = JSON.stringify({
          contents: [{
            parts: [
              { inline_data: { mime_type: mimeType || 'audio/webm', data: audioBase64 } },
              { text: prompt },
            ],
          }],
          generationConfig: { maxOutputTokens: 2048, temperature: 0.1 },
        });
        const text = await new Promise((resolve, reject) => {
          const req = https.request(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            { method: 'POST', headers: { 'Content-Type': 'application/json' }, timeout: 25000 },
            (res) => {
              const chunks = [];
              res.on('data', c => chunks.push(c));
              res.on('end', () => {
                const raw = Buffer.concat(chunks).toString('utf-8');
                if (res.statusCode !== 200) {
                  return reject(new Error(`${model}: HTTP ${res.statusCode} ${raw.slice(0, 150)}`));
                }
                try {
                  const json = JSON.parse(raw);
                  const out = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
                  resolve(out.trim());
                } catch (e) { reject(e); }
              });
            }
          );
          req.on('error', reject);
          req.on('timeout', () => { req.destroy(); reject(new Error('dictation timeout')); });
          req.write(body);
          req.end();
        });
        return text;
      } catch (e) {
        lastError = e;
        if (/429|403|quota|rate|limit|exhausted/i.test(String(e.message))) {
          markKeyExhausted(apiKey, e.message);
          break; // rotate immediately to next API key
        }
      }
    }
  }
  throw lastError || new Error('Voice dictation failed');
}

module.exports = {
  GeminiClient: { transcribe, dictate, extractSegmentsAndCleanText },
  getKeyPool,
  markKeyExhausted,
  uploadFileSimple,
  MODELS,
};
