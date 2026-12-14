
const https = require('https');
const fs = require('fs');
const KEY = process.argv[2];
const model = process.argv[3];
const body = process.argv[4];

const req = https.request(
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${KEY}`,
  { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    timeout: 900000 }, (res) => {
    let data = '';
    res.on('data', c => data += c);
    res.on('end', () => {
      fs.writeFileSync(process.argv[5], data);
      console.log('DONE status=' + res.statusCode);
    });
  });
req.on('error', e => { fs.writeFileSync(process.argv[5], 'ERR ' + e.message); console.log('DONE err'); });
req.on('timeout', () => { req.destroy(); fs.writeFileSync(process.argv[5], 'ERR timeout'); console.log('DONE timeout'); });
req.end(body);
