// Gemini Cross-Validation Pipeline (Tier 3)
// Uploads denoised audio + live draft + offline ASR to Gemini API,
// gets back validated_segments with confidence flags.
const https = require('https');
const fs = require('fs');
const path = require('path');

const DEFAULT_GEMINI_API_KEY = '';
const MODELS = ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-3.5-flash', 'gemini-3.8-flash'];

function getApiKey(overrideKey) {
    return (overrideKey && overrideKey.trim()) || process.env.GEMINI_API_KEY || DEFAULT_GEMINI_API_KEY;
}

function uploadToGemini(filePath, apiKey) {
    return new Promise((resolve, reject) => {
        const fileSize = fs.statSync(filePath).size;
        const mime = filePath.endsWith('.wav') ? 'audio/wav' : 'audio/mp4';
        const meta = JSON.stringify({ file: { display_name: path.basename(filePath) } });

        const r1 = https.request(
            `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${apiKey}`,
            { method: 'POST', headers: {
                'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start',
                'X-Goog-Upload-Header-Content-Length': String(fileSize),
                'X-Goog-Upload-Header-Content-Type': mime,
                'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(meta),
            }, timeout: 30000 },
            (res) => {
                const uploadUrl = res.headers['x-goog-upload-url'];
                res.resume();
                if (!uploadUrl) return reject(new Error('no upload url'));
                const r2 = https.request(uploadUrl, { method: 'POST', headers: {
                    'Content-Length': fileSize, 'X-Goog-Upload-Offset': '0',
                    'X-Goog-Upload-Command': 'upload, finalize',
                }, timeout: 600000 }, (res2) => {
                    const chunks = [];
                    res2.on('data', c => chunks.push(c));
                    res2.on('end', () => {
                        try {
                            const json = JSON.parse(Buffer.concat(chunks).toString());
                            if (json.file) resolve({ name: json.file.name, uri: json.file.uri, mime });
                            else reject(new Error('upload finalize failed'));
                        } catch (e) { reject(e); }
                    });
                });
                r2.on('error', reject);
                fs.createReadStream(filePath).pipe(r2);
            }
        );
        r1.on('error', reject);
        r1.end(meta);
    });
}

function buildPrompt(liveDraft, offlineAsr, glossaryTerms) {
    const glossaryText = glossaryTerms && glossaryTerms.length
        ? '\nBiography Glossary (use these exact spellings):\n' +
          glossaryTerms.map(t => `- ${t.term_ml} (${t.term_en || ''}) [${t.category}]`).join('\n')
        : '';

    return `You are an expert Malayalam transcriber doing cross-validation of an interview recording.

You have THREE sources:
1. The actual AUDIO RECORDING (primary ground truth - listen carefully)
2. The LIVE DRAFT from Android on-device speech recognition (may have errors in noisy segments)
3. The OFFLINE ASR from PC whisper-large-v3 (may miss words in distant/mumbled speech)

Your task:
- Listen to the audio and cross-validate both transcripts against what you hear
- Reconcile conflicts between live and offline ASR drafts
- Restore proper Malayalam punctuation and paragraph breaks
- Preserve Manglish/English proper nouns exactly as spoken
- Flag segments where audio is unclear or sources disagree
${glossaryText}

Output STRICT JSON (no markdown, no code fences) with this exact schema:
{"validated_segments": [{
  "start_ms": <number>,
  "end_ms": <number>,
  "speaker": "<speaker label>",
  "final_malayalam_text": "<reconciled Malayalam text>",
  "live_draft_text": "<from live draft>",
  "local_asr_text": "<from offline ASR>",
  "confidence": "high|medium|low",
  "flag_reason": "<reason if medium/low, empty string if high>"
}]}

LIVE DRAFT:
${liveDraft || '(no live draft available)'}

OFFLINE ASR:
${offlineAsr || '(no offline ASR available)'}`;
}

function streamCrossValidate(uploaded, prompt, onProgress, apiKey) {
    return new Promise((resolve, reject) => {
        let modelIdx = 0;
        let lastError = null;

        const tryModel = () => {
            if (modelIdx >= MODELS.length) return reject(lastError || new Error('All models failed'));
            const model = MODELS[modelIdx];
            const body = JSON.stringify({
                contents: [{ parts: [
                    { file_data: { mime_type: uploaded.mime, file_uri: uploaded.uri } },
                    { text: prompt },
                ]}],
                generationConfig: {
                    maxOutputTokens: 65536,
                    responseMimeType: 'application/json',
                },
            });

            const req = https.request(
                `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
                { method: 'POST', headers: { 'Content-Type': 'application/json' }, timeout: 300000 },
                (res) => {
                    const chunks = [];
                    res.on('data', c => chunks.push(c));
                    res.on('end', () => {
                        if (res.statusCode !== 200) {
                            onProgress?.(`⚠ ${model} HTTP ${res.statusCode}. Trying next model…`);
                            lastError = new Error(`${model}: HTTP ${res.statusCode}`);
                            modelIdx++;
                            setTimeout(tryModel, 1500);
                            return;
                        }
                        try {
                            const json = JSON.parse(Buffer.concat(chunks).toString());
                            const text = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
                            // Strip markdown code fences if present
                            const clean = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
                            const parsed = JSON.parse(clean);
                            resolve(parsed);
                        } catch (e) {
                            onProgress?.(`⚠ ${model} returned invalid JSON. Trying next model…`);
                            lastError = e;
                            modelIdx++;
                            setTimeout(tryModel, 1500);
                        }
                    });
                }
            );
            req.on('error', (e) => { lastError = e; modelIdx++; setTimeout(tryModel, 2000); });
            req.on('timeout', () => { req.destroy(); lastError = new Error('timeout'); modelIdx++; setTimeout(tryModel, 1000); });
            req.write(body);
            req.end();
        };

        tryModel();
    });
}

async function crossValidate(enhancedAudioPath, liveDraftText, offlineAsrText, glossaryTerms, onProgress, apiKeyOverride) {
    const apiKey = getApiKey(apiKeyOverride);
    onProgress?.('Uploading enhanced audio to Gemini…');
    const uploaded = await uploadToGemini(enhancedAudioPath, apiKey);
    onProgress?.('Audio uploaded. Running cross-validation…');

    const prompt = buildPrompt(liveDraftText, offlineAsrText, glossaryTerms);
    const result = await streamCrossValidate(uploaded, prompt, onProgress, apiKey);

    // Cleanup uploaded file
    try {
        https.request(`https://generativelanguage.googleapis.com/v1beta/${uploaded.name}?key=${apiKey}`,
            { method: 'DELETE' }).end();
    } catch {}

    return result;
}

module.exports = { crossValidate };
