// Offline Malayalam ASR engine (Tier 2)
// Pipeline: ffmpeg (afftdn + loudnorm + highpass=f=90) → 16kHz mono WAV → sherpa-onnx whisper-turbo
// Produces local_asr_segments with timestamps. Zero cloud calls.
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

const MODELS_DIR = path.join(__dirname, 'models', 'whisper-turbo');
const FFMPEG = path.join(__dirname, 'node_modules', 'ffmpeg-static', 'ffmpeg.exe');

function ffmpegPath() {
  if (fs.existsSync(FFMPEG)) return FFMPEG;
  return 'ffmpeg'; // fallback to system PATH
}

// Step 1: Denoise + normalize + highpass → 16kHz mono WAV
function preprocessAudio(inputPath, outputPath, onProgress) {
  return new Promise((resolve, reject) => {
    const args = [
      '-y',                            // overwrite
      '-i', inputPath,
      '-af', 'afftdn,loudnorm=I=-16:TP=-1.5:LRA=11,highpass=f=90',  // denoise + normalize + rumble cut
      '-ar', '16000',                  // 16kHz for ASR
      '-ac', '1',                      // mono
      '-sample_fmt', 's16',           // 16-bit PCM
      outputPath,
    ];
    onProgress?.('Running ffmpeg noise reduction + normalization…');
    execFile(ffmpegPath(), args, { timeout: 600000, maxBuffer: 1024 * 1024 * 10 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`ffmpeg failed: ${err.message}\n${stderr.slice(-300)}`));
      if (!fs.existsSync(outputPath)) return reject(new Error('ffmpeg produced no output'));
      resolve(outputPath);
    });
  });
}

// Step 2: Run sherpa-onnx offline ASR on the enhanced WAV
// sherpa-onnx-node uses the non-streaming ASR API with whisper models
async function runOfflineAsr(wavPath, onProgress) {
  const sherpa = require('sherpa-onnx-node');

  const encoder = path.join(MODELS_DIR, 'turbo-encoder.int8.onnx');
  const decoder = path.join(MODELS_DIR, 'turbo-decoder.int8.onnx');
  const tokens = path.join(MODELS_DIR, 'turbo-tokens.txt');

  if (!fs.existsSync(encoder) || !fs.existsSync(decoder) || !fs.existsSync(tokens)) {
    throw new Error(`Model files missing. Expected in ${MODELS_DIR}`);
  }

  onProgress?.('Loading whisper-turbo ONNX model (this takes ~10s on first load)…');

  const config = {
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      whisper: {
        encoder: encoder,
        decoder: decoder,
        language: 'ml',       // Malayalam
        task: 'transcribe',
        tailPaddings: -1,
      },
      tokens: tokens,
      numThreads: Math.max(1, os.cpus().length - 1),
      debug: false,
      provider: 'cpu',
    },
  };

  const recognizer = new sherpa.OfflineRecognizer(config);
  const stream = recognizer.createStream();
  stream.acceptWaveform({ sampleRate: 16000, samples: readWavSamples(wavPath) });

  onProgress?.('Running offline inference on CPU…');
  recognizer.decode(stream);

  const result = stream.result;
  onProgress?.('Done.');

  recognizer.release?.();

  return {
    text: result.text || '',
    timestamps: result.timestamps || [],
    tokens: result.tokens || [],
  };
}

// Read WAV file samples as Float32Array (sherpa-onnx expects float samples 0..1)
function readWavSamples(wavPath) {
  const buf = fs.readFileSync(wavPath);
  // Parse WAV header (standard 44-byte header, but be flexible)
  let offset = 12; // skip RIFF header
  let sampleRate = 16000;
  let channels = 1;
  let bitsPerSample = 16;
  let dataOffset = 44;

  while (offset < buf.length - 8) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ') {
      channels = buf.readUInt16LE(offset + 10);
      sampleRate = buf.readUInt32LE(offset + 12);
      bitsPerSample = buf.readUInt16LE(offset + 22);
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      break;
    }
    offset += 8 + chunkSize;
  }

  const bytesPerSample = bitsPerSample / 8;
  const numSamples = Math.floor((buf.length - dataOffset) / (bytesPerSample * channels));
  const samples = new Float32Array(numSamples);

  for (let i = 0; i < numSamples; i++) {
    const pos = dataOffset + i * bytesPerSample * channels;
    // Read first channel
    if (bitsPerSample === 16) {
      samples[i] = buf.readInt16LE(pos) / 32768.0;
    } else if (bitsPerSample === 32) {
      samples[i] = buf.readFloatLE(pos);
    }
  }
  return samples;
}

// Full pipeline
async function offlineTranscribe(inputAudioPath, onProgress) {
  const tmpWav = path.join(path.dirname(inputAudioPath),
    path.basename(inputAudioPath, path.extname(inputAudioPath)) + '_enhanced_16k.wav');

  try {
    // Step 1: ffmpeg preprocessing
    const enhanced = await preprocessAudio(inputAudioPath, tmpWav, onProgress);

    // Step 2: sherpa-onnx inference
    const result = await runOfflineAsr(enhanced, onProgress);

    return {
      text: result.text,
      enhancedAudioPath: enhanced,
      segments: [{
        start_ms: 0,
        end_ms: 0,  // whisper-turbo in sherpa-onnx doesn't always return per-word timestamps
        text: result.text,
      }],
    };
  } finally {
    // Clean up temp WAV (keep the enhanced version for Gemini upload)
  }
}

const os = require('os');
module.exports = { offlineTranscribe, preprocessAudio, ffmpegPath };
