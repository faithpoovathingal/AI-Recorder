
const https = require('https');
const fs = require('fs');
const KEY = process.argv[2];
const filePath = process.argv[3];
const fileSize = fs.statSync(filePath).size;
const meta = JSON.stringify({ file: { display_name: 'Interview_tail' } });
const r1 = https.request(
  `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${KEY}`,
  { method: 'POST', headers: {
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(fileSize),
      'X-Goog-Upload-Header-Content-Type': 'audio/mpeg',
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(meta),
    }}, (res) => {
    const uploadUrl = res.headers['x-goog-upload-url'];
    res.resume();
    if (!uploadUrl) { console.error('no url'); process.exit(1); }
    const buf = fs.readFileSync(filePath);
    const r2 = https.request(uploadUrl, { method: 'POST', headers: {
      'Content-Length': fileSize,
      'X-Goog-Upload-Offset': '0',
      'X-Goog-Upload-Command': 'upload, finalize',
    }}, (res2) => {
      let body = '';
      res2.on('data', c => body += c);
      res2.on('end', () => console.log('RESULT:' + body));
    });
    r2.on('error', e => { console.error('ERR2:' + e.message); process.exit(1); });
    r2.end(buf);
  });
r1.on('error', e => { console.error('ERR1:' + e.message); process.exit(1); });
r1.end(meta);
