// Addon OCR & Book Cleanup Engine for AI Recorder Companion
// Supports:
//   1. Malayalam Book / Photo OCR (JPG, PNG, WebP, BMP) — single or multi-page batch
//   2. Scanned / Legacy-font PDF OCR (native Gemini PDF vision)
//   3. Book Formatting & Spelling Cleanup ('spelling' | 'narrative')
const https = require('https');
const fs = require('fs');
const path = require('path');
const { getKeyPool, markKeyExhausted, uploadFileSimple, MODELS } = require('./gemini-client.js');

function mimeForFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.jpg': case '.jpeg': return 'image/jpeg';
    case '.png': return 'image/png';
    case '.webp': return 'image/webp';
    case '.bmp': return 'image/bmp';
    case '.pdf': return 'application/pdf';
    default: return 'application/octet-stream';
  }
}

const keepAliveAgent = new https.Agent({ keepAlive: true });
const FAST_TEXT_MODELS = ['gemini-2.5-flash-lite', 'gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-flash-latest', ...MODELS];
let cachedFastTextModel = null;

function callGeminiWithParts(parts, apiKey, model, maxOutputTokens = 16384, disableThinking = false) {
  return new Promise((resolve, reject) => {
    const genCfg = { maxOutputTokens, temperature: 0.1 };
    if (disableThinking) genCfg.thinkingConfig = { thinkingBudget: 0 };
    const body = JSON.stringify({
      contents: [{ parts }],
      generationConfig: genCfg,
    });
    const req = https.request(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, timeout: 120000, agent: keepAliveAgent },
      (res) => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf-8');
          if (res.statusCode !== 200) {
            return reject(new Error(`${model}: HTTP ${res.statusCode} ${raw.slice(0, 180)}`));
          }
          try {
            const json = JSON.parse(raw);
            const text = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
            resolve(text.trim());
          } catch (e) { reject(e); }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('OCR request timeout')); });
    req.write(body);
    req.end();
  });
}

async function runWithKeyRotation(buildPartsFn, keyOverrides, onProgress, useFileUploadForPath = null) {
  const keys = getKeyPool(keyOverrides);
  let lastError = null;
  for (let kIdx = 0; kIdx < keys.length; kIdx++) {
    const apiKey = keys[kIdx];
    let uploaded = null;
    try {
      if (useFileUploadForPath) {
        onProgress?.(`Uploading file for OCR${keys.length > 1 ? ` [Key ${kIdx + 1}/${keys.length}]` : ''}…`);
        uploaded = await uploadFileSimple(useFileUploadForPath, apiKey);
      }
      const parts = buildPartsFn(uploaded);
      for (const model of MODELS) {
        try {
          const text = await callGeminiWithParts(parts, apiKey, model, 65536);
          if (uploaded) {
            try { https.request(`https://generativelanguage.googleapis.com/v1beta/${uploaded.name}?key=${apiKey}`, { method: 'DELETE' }).end(); } catch {}
          }
          return text;
        } catch (e) {
          lastError = e;
          if (/429|403|quota|rate|limit|exhausted/i.test(String(e.message))) {
            markKeyExhausted(apiKey, e.message);
            break; // switch to next key
          }
        }
      }
    } catch (err) {
      lastError = err;
      markKeyExhausted(apiKey, err.message);
    }
    if (uploaded) {
      try { https.request(`https://generativelanguage.googleapis.com/v1beta/${uploaded.name}?key=${apiKey}`, { method: 'DELETE' }).end(); } catch {}
    }
  }
  throw lastError || new Error('OCR failed on all keys');
}

function buildOcrPrompt(lang = null) {
  const langName = lang?.name || 'Malayalam';
  const scriptRule = lang?.scriptRule || `Use accurate Unicode ${langName} orthography and punctuation.`;
  return `You are an expert ${langName} OCR engine for printed books, manuscripts, and scanned documents.
Extract ALL readable text from this page into clean, accurate Unicode ${langName}.
Strict Rules:
1. Output ONLY the extracted text—no commentary, no markdown code fences, no page numbers or running book headers/footers.
2. Preserve natural paragraph breaks. Join words that were split across lines with a hyphen.
3. Preserve English proper nouns, dates, and numbers accurately.
4. Do NOT summarize, translate, or skip any sentence.
5. ${scriptRule}`;
}

async function ocrImages(imagePaths, onProgress, keyOverrides, lang = null) {
  const sorted = [...imagePaths].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const ocrPrompt = buildOcrPrompt(lang);
  const pages = [];
  for (let i = 0; i < sorted.length; i++) {
    const imgPath = sorted[i];
    onProgress?.(`Scanning page ${i + 1} of ${sorted.length}: ${path.basename(imgPath)}…`);
    const b64 = fs.readFileSync(imgPath).toString('base64');
    const mime = mimeForFile(imgPath);
    const text = await runWithKeyRotation(
      () => [{ inline_data: { mime_type: mime, data: b64 } }, { text: ocrPrompt }],
      keyOverrides,
      onProgress
    );
    if (text) pages.push(text.trim());
  }
  return pages.join('\n\n');
}

async function ocrPdf(pdfPath, onProgress, keyOverrides, lang = null) {
  const size = fs.statSync(pdfPath).size;
  const langName = lang?.name || 'Malayalam';
  const pdfPrompt = `${buildOcrPrompt(lang)}\nExtract text from ALL pages of this PDF document in order.`;
  // Use inline_data for small PDFs (< 12MB), File API for larger PDFs
  if (size < 12 * 1024 * 1024) {
    onProgress?.(`Reading PDF (${(size / 1048576).toFixed(1)} MB) with ${langName} OCR…`);
    const b64 = fs.readFileSync(pdfPath).toString('base64');
    return await runWithKeyRotation(
      () => [{ inline_data: { mime_type: 'application/pdf', data: b64 } }, { text: pdfPrompt }],
      keyOverrides,
      onProgress
    );
  }
  return await runWithKeyRotation(
    (uploaded) => [{ file_data: { mime_type: 'application/pdf', file_uri: uploaded.uri } }, { text: pdfPrompt }],
    keyOverrides,
    onProgress,
    pdfPath
  );
}

async function cleanTranscriptForBook(text, mode, onProgress, keyOverrides, lang = null) {
  const langName = lang?.name || 'Malayalam';
  const speaker = lang?.speaker || 'വ്യക്തി';
  const scriptRule = lang?.scriptRule || `Fix ${langName} spelling and punctuation.`;
  const prompt = mode === 'narrative'
    ? `You are a skilled ${langName} book editor helping prepare an oral biography/interview for print.
Convert and clean the following ${langName} text into smooth, well-punctuated book narrative paragraphs.
Strict Rules:
1. Preserve EVERY fact, name, date, and meaning—do NOT invent or omit content.
2. Remove spoken filler sounds and stutters while keeping the speaker's natural voice.
3. ${scriptRule}
4. Output ONLY the cleaned ${langName} text—no explanations or extra comments.

TEXT:
${text}`
    : `You are an expert ${langName} proofreader.
Fix spelling, Unicode script errors, and punctuation in the following ${langName} transcript.
Strict Rules:
1. Keep EVERY sentence, speaker label (**${speaker} 1:** etc.), and paragraph structure intact—do NOT rewrite or summarize.
2. Fix only obvious spelling/OCR mistakes and missing punctuation.
3. ${scriptRule}
4. Output ONLY the corrected text—no explanations.

TEXT:
${text}`;

  onProgress?.(mode === 'narrative' ? 'Formatting for book…' : 'Fixing spelling & punctuation…');
  return await runWithKeyRotation(
    () => [{ text: prompt }],
    keyOverrides,
    onProgress
  );
}

async function rewriteSelectionForBook({ selectedText, contextBefore = '', contextAfter = '', lang = null }, onProgress, keyOverrides) {
  const ctxB = String(contextBefore || '').slice(-450);
  const ctxA = String(contextAfter || '').slice(0, 250);
  const langName = lang?.name || 'Malayalam';
  const speaker = lang?.speaker || 'വ്യക്തി';
  const scriptRule = lang?.scriptRule || '';
  const prompt = `Rewrite ONLY <<<SELECTED>>> into seamless first-person ${langName} book prose.
- Merge Q&A/interview lines into direct first-person narrative. Remove speaker labels (**${speaker} 1:**, etc.) and question framing.
- Match tone, tense, and continuity with BEFORE and AFTER without repeating them. Fix spelling/fillers.
- ${scriptRule}
- Output ONLY the rewritten ${langName} text.

BEFORE: ${ctxB || '(start)'}
<<<SELECTED>>>
${selectedText}
<<<END>>>
AFTER: ${ctxA || '(end)'}`;

  onProgress?.('Rewriting selection into book narrative…');
  const keys = getKeyPool(keyOverrides);
  const modelOrder = [...new Set([cachedFastTextModel, ...FAST_TEXT_MODELS].filter(Boolean))];
  const maxOut = Math.min(4096, Math.max(512, selectedText.length * 2));
  let lastError = null;

  for (const apiKey of keys) {
    for (const model of modelOrder) {
      try {
        let out;
        try {
          out = await callGeminiWithParts([{ text: prompt }], apiKey, model, maxOut, true);
        } catch (e1) {
          if (/400|thinking/i.test(String(e1.message))) {
            out = await callGeminiWithParts([{ text: prompt }], apiKey, model, maxOut, false);
          } else {
            throw e1;
          }
        }
        cachedFastTextModel = model;
        return out;
      } catch (e) {
        lastError = e;
        if (/429|403|quota|rate|limit|exhausted/i.test(String(e.message))) {
          markKeyExhausted(apiKey, e.message);
          break;
        }
      }
    }
  }
  throw lastError || new Error('AI Assist failed on all keys');
}

module.exports = { ocrImages, ocrPdf, cleanTranscriptForBook, rewriteSelectionForBook };
