
const sherpa = require('sherpa-onnx-node');
const path = require('path');
const fs = require('fs');

const MODEL_DIR = process.argv[3];
const SAMPLE_RATE = 16000;
const WINDOW_SECONDS = 28;

async function main() {
    const wavPath = process.argv[2];
    const langCode = process.argv[4] || 'ml';

    const config = {
        featConfig: { sampleRate: SAMPLE_RATE, featureDim: 80 },
        modelConfig: {
            whisper: {
                encoder: path.join(MODEL_DIR, 'large-v3-encoder.int8.onnx'),
                decoder: path.join(MODEL_DIR, 'large-v3-decoder.int8.onnx'),
                language: langCode,
                task: 'transcribe',
                tailPaddings: -1,
            },
            tokens: path.join(MODEL_DIR, 'large-v3-tokens.txt'),
            numThreads: 4,
            debug: false,
            provider: 'cpu',
        },
    };

    const recognizer = new sherpa.OfflineRecognizer(config);

    const buf = fs.readFileSync(wavPath);
    let dataOffset = 44;
    let offset = 12;
    while (offset < buf.length - 8) {
        const chunkId = buf.toString('ascii', offset, offset + 4);
        const chunkSize = buf.readUInt32LE(offset + 4);
        if (chunkId === 'data') { dataOffset = offset + 8; break; }
        offset += 8 + chunkSize;
    }
    const numSamples = Math.floor((buf.length - dataOffset) / 2);
    const allSamples = new Float32Array(numSamples);
    for (let i = 0; i < numSamples; i++) {
        allSamples[i] = buf.readInt16LE(dataOffset + i * 2) / 32768.0;
    }

    const windowSamples = WINDOW_SECONDS * SAMPLE_RATE;
    const totalWindows = Math.ceil(numSamples / windowSamples);
    process.stderr.write('Processing ' + totalWindows + ' windows...\n');

    const segments = [];
    let fullText = '';

    for (let w = 0; w < totalWindows; w++) {
        const startSample = w * windowSamples;
        const endSample = Math.min(startSample + windowSamples, numSamples);
        const chunk = allSamples.slice(startSample, endSample);
        const startMs = Math.round(startSample / SAMPLE_RATE * 1000);
        const endMs = Math.round(endSample / SAMPLE_RATE * 1000);

        const stream = recognizer.createStream();
        stream.acceptWaveform({ sampleRate: SAMPLE_RATE, samples: chunk });
        recognizer.decode(stream);
        const result = recognizer.getResult(stream);
        const text = (result && result.text) ? result.text.trim() : '';

        if (text) {
            segments.push({ start_ms: startMs, end_ms: endMs, text: text });
            fullText += (fullText ? '\n' : '') + text;
        }
        process.stderr.write('  W' + (w+1) + '/' + totalWindows + ' (' + text.length + ' chars)\n');
    }

    recognizer.release && recognizer.release();

    const wavBase = path.basename(wavPath).replace(/\.wav$/, '');
const outPath = path.join(path.dirname(wavPath), wavBase + '_local_asr.json');
    fs.writeFileSync(outPath, JSON.stringify({ segments, text: fullText }, null, 2));
    fs.writeFileSync(outPath.replace('.json', '.txt'), fullText, 'utf-8');
    console.log('DONE: ' + fullText.length + ' chars, ' + segments.length + ' segments');
    console.log('Saved: ' + outPath);
}
main().catch(e => { console.error('FAILED:', e.message); process.exit(1); });
