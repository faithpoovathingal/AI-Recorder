// Voice Quality & Distance Analyzer for AI Recorder Companion (Desktop)
// Measures SNR, active speech level, dynamic range (multi-speaker quiet/far turns),
// high-frequency clarity proxy (zero-crossing & first-difference spectral slope),
// and clipping on 16kHz mono float32 PCM.
// Recommends: 'offline' (TinyASR) for crisp close-mic / studio / YouTube audio,
//             'online'  (Gemini) for distant room mics, noisy audio, or multi-speaker interviews.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

function resolveFfmpeg() {
  try {
    const p = require('ffmpeg-static');
    if (p && fs.existsSync(p)) return p;
  } catch {}
  const fallbackWin = path.join(__dirname, 'node_modules', 'ffmpeg-static', 'ffmpeg.exe');
  if (fs.existsSync(fallbackWin)) return fallbackWin;
  const fallbackUnix = path.join(__dirname, 'node_modules', 'ffmpeg-static', 'ffmpeg');
  if (fs.existsSync(fallbackUnix)) return fallbackUnix;
  return 'ffmpeg';
}

function percentile(sorted, p) {
  if (!sorted.length) return -90;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * sorted.length)));
  return sorted[idx];
}

function analyzePcmSamples(samples, sampleRate = 16000) {
  const frameLen = Math.floor(sampleRate * 0.03); // 30ms frames
  const totalFrames = Math.floor(samples.length / frameLen);
  if (totalFrames < 10) {
    return {
      ok: true,
      durationSampledSec: samples.length / sampleRate,
      clarityScore: 50,
      snrDb: 0,
      speechLevelDb: -40,
      dynamicRangeDb: 0,
      speechRatio: 0,
      hfRatio: 0,
      clipPct: 0,
      distance: 'moderate',
      recommended: 'online',
      badgeLabel: 'Online Recommended',
      reason: 'Recording is very short — Gemini online transcription recommended.',
    };
  }

  const dbs = [];
  const hfRatios = [];
  let clipped = 0;

  for (let f = 0; f < totalFrames; f++) {
    const start = f * frameLen;
    let sumSq = 0;
    let diffSq = 0;
    let prev = samples[start];
    for (let i = 0; i < frameLen; i++) {
      const s = samples[start + i];
      sumSq += s * s;
      const d = s - prev;
      diffSq += d * d;
      prev = s;
      if (Math.abs(s) >= 0.985) clipped++;
    }
    const rms = Math.sqrt(sumSq / frameLen);
    const db = rms > 1e-6 ? 20 * Math.log10(rms) : -96;
    dbs.push(db);
    // Spectral brightness proxy: first-difference RMS / signal RMS
    // Close-mic crisp speech keeps higher-frequency consonants; far room mics roll off highs.
    const diffRms = Math.sqrt(diffSq / frameLen);
    hfRatios.push(rms > 1e-4 ? diffRms / rms : 0);
  }

  const sortedDb = [...dbs].sort((a, b) => a - b);
  const noiseFloorDb = percentile(sortedDb, 15);
  const p50 = percentile(sortedDb, 50);
  const p85 = percentile(sortedDb, 85);

  const snrDb = Math.max(0, p85 - noiseFloorDb);
  const activeThresh = Math.max(-50, noiseFloorDb + 7.5);
  const activeDbs = [];
  let activeDbSum = 0;
  let activeHfSum = 0;
  for (let i = 0; i < dbs.length; i++) {
    if (dbs[i] >= activeThresh) {
      activeDbs.push(dbs[i]);
      activeDbSum += dbs[i];
      activeHfSum += hfRatios[i];
    }
  }
  const activeCount = activeDbs.length;
  const speechRatio = activeCount / totalFrames;
  const speechLevelDb = activeCount > 0 ? activeDbSum / activeCount : p50;
  const avgHf = activeCount > 0 ? activeHfSum / activeCount : 0;
  const sortedActive = [...activeDbs].sort((a, b) => a - b);
  // Active speech dynamic range (excludes pauses/silence): high value = near interviewer + far/quiet guest
  const dynamicRangeDb = activeCount > 8 ? Math.max(0, percentile(sortedActive, 95) - percentile(sortedActive, 15)) : 0;
  const clipPct = (clipped / Math.max(1, samples.length)) * 100;

  // Distance estimation:
  // - Close-mic / YouTube / studio voice: louder active speech (>= -24 dBFS), strong SNR (>= 19 dB), crisp HF (>= 0.44)
  // - Far room mic / quiet interview: softer speech (< -29 dBFS) OR low SNR (< 14 dB) OR muffled HF (< 0.34)
  let distance = 'moderate';
  if (speechLevelDb >= -24 && snrDb >= 19 && avgHf >= 0.44) {
    distance = 'near';
  } else if (speechLevelDb < -29 || snrDb < 14 || avgHf < 0.34) {
    distance = 'far';
  }

  // Composite clarity score (0..100)
  const snrScore = Math.min(45, Math.max(0, (snrDb - 6) * 2.1));
  const levelScore = Math.min(25, Math.max(0, (speechLevelDb + 40) * 1.15));
  const hfScore = Math.min(25, Math.max(0, (avgHf - 0.20) * 58));
  const densityScore = speechRatio >= 0.25 ? 5 : (speechRatio / 0.25) * 5;
  const clipPenalty = Math.min(18, clipPct * 12);
  const clarityScore = Math.round(Math.max(0, Math.min(100, snrScore + levelScore + hfScore + densityScore - clipPenalty)));

  // Recommendation decision (conservative toward Gemini for far/multi-speaker room interviews!)
  const recommendOffline = distance === 'near' && clarityScore >= 68 && snrDb >= 18 && dynamicRangeDb <= 20 && clipPct < 1.5;
  const recommended = recommendOffline ? 'offline' : 'online';

  let reason;
  if (recommendOffline) {
    reason = `Crisp close-mic voice (SNR ${snrDb.toFixed(0)} dB · clarity ${clarityScore}/100) — Offline TinyASR is fast, accurate & free.`;
  } else if (distance === 'far') {
    reason = `Far / room-mic voice detected (SNR ${snrDb.toFixed(0)} dB · level ${speechLevelDb.toFixed(0)} dBFS) — Online Gemini recommended so quiet speakers aren't missed.`;
  } else if (dynamicRangeDb > 22) {
    reason = `Wide speaker volume gap (${dynamicRangeDb.toFixed(0)} dB range) — Online Gemini recommended for multi-speaker interviews.`;
  } else {
    reason = `Moderate clarity (SNR ${snrDb.toFixed(0)} dB · clarity ${clarityScore}/100) — Online Gemini recommended for best punctuation & proper nouns.`;
  }

  return {
    ok: true,
    durationSampledSec: Number((samples.length / sampleRate).toFixed(1)),
    clarityScore,
    snrDb: Number(snrDb.toFixed(1)),
    speechLevelDb: Number(speechLevelDb.toFixed(1)),
    dynamicRangeDb: Number(dynamicRangeDb.toFixed(1)),
    speechRatio: Number((speechRatio * 100).toFixed(1)),
    hfRatio: Number(avgHf.toFixed(2)),
    clipPct: Number(clipPct.toFixed(2)),
    distance,
    recommended,
    badgeLabel: recommendOffline ? 'Offline Recommended (TinyASR)' : 'Online Recommended (Gemini)',
    reason,
  };
}

// Decode up to 75 seconds from the start (skipping first 1s intro) for fast < 1s quality inspection
async function analyzeAudioFile(audioPath) {
  if (!audioPath || !fs.existsSync(audioPath)) {
    return { ok: false, error: 'Audio file not found' };
  }
  const tmpPcm = path.join(os.tmpdir(), `air_qa_${Date.now()}_${Math.random().toString(36).slice(2)}.f32`);
  const ffmpeg = resolveFfmpeg();
  try {
    await new Promise((resolve, reject) => {
      execFile(
        ffmpeg,
        ['-y', '-i', audioPath, '-t', '75', '-ar', '16000', '-ac', '1', '-f', 'f32le', tmpPcm],
        { timeout: 30000, maxBuffer: 8 * 1024 * 1024 },
        (err) => (err ? reject(new Error(`ffmpeg analyze failed: ${err.message}`)) : resolve())
      );
    });
    const buf = fs.readFileSync(tmpPcm);
    const numSamples = Math.floor(buf.length / 4);
    const samples = new Float32Array(buf.buffer, buf.byteOffset, numSamples);
    return analyzePcmSamples(samples, 16000);
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  } finally {
    try { fs.unlinkSync(tmpPcm); } catch {}
  }
}

module.exports = { analyzeAudioFile, analyzePcmSamples, resolveFfmpeg };
