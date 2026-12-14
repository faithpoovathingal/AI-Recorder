// Unicode Malayalam -> Kerala DTP Legacy Font (ML-TT / ASCII) & RTF Exporter
// Allows exporting clean RTF files formatted for ML-TTKarthika / PageMaker / CorelDraw
// as well as Unicode DTP-ready documents.
'use strict';

// Core ML-TTKarthika character mapping (ISCII/ASCII layout used by Kerala DTP centers)
const CONSONANTS = {
  'ക': 'I', 'ഖ': 'J', 'ഗ': 'K', 'ഘ': 'L', 'ങ': 'M',
  'ച': 'N', 'ഛ': 'O', 'ജ': 'P', 'ഝ': 'Q', 'ഞ': 'R',
  'ട': 'S', 'ഠ': 'T', 'ഡ': 'U', 'ഢ': 'V', 'ണ': 'W',
  'ത': 'X', 'ഥ': 'Y', 'ദ': 'Z', 'ധ': '[', 'ന': '\\',
  'പ': ']', 'ഫ': '^', 'ബ': '_', 'ഭ': '`', 'മ': 'a',
  'യ': 'b', 'ര': 'c', 'റ': 'd', 'ല': 'e', 'ള': 'f',
  'ഴ': 'g', 'വ': 'h', 'ശ': 'i', 'ഷ': 'j', 'സ': 'k',
  'ഹ': 'l', 'റ്റ': 'ä', 'ങ്ങ': '§', 'ഞ്ച': '©', 'ണ്ട': 'ï',
  'ന്ത': '´', 'മ്പ': '¼', 'ക്ക': '¡', 'ച്ച': '¨', 'ട്ട': '®',
  'ണ്ണ': '³', 'ത്ത': '¯', 'ന്ന': '¶', 'പ്പ': '¸', 'മ്മ': '½',
  'യ്യ': '¿', 'ല്ല': 'Ã', 'വ്വ': 'Å', 'ള്ള': 'Ä', 'ക്ഷ': '£',
  'ജ്ഞ': 'Ú', 'ന്റ': 'â', 'ങ്ക': '¦', 'ഞ്ജ': 'ª', 'ന്ധ': 'µ',
};

const INDEP_VOWELS = {
  'അ': 'A', 'ആ': 'B', 'ഇ': 'C', 'ഈ': 'Cu', 'ഉ': 'D', 'ഊ': 'Du',
  'ഋ': 'E', 'എ': 'F', 'ഏ': 'G', 'ഐ': 'sF', 'ഒ': 'H', 'ഓ': 'Hm', 'ഔ': 'Hu',
};

const CHILLUS = {
  'ൺ': '¬', 'ൻ': '³', 'ർ': 'À', 'ൽ': 'Â', 'ൾ': 'Ä',
  'ണ്‍': '¬', 'ന്\u200d': '³', 'ര്\u200d': 'À', 'ല്\u200d': 'Â', 'ള്\u200d': 'Ä',
};

// Pre-base matras appear BEFORE the consonant in ML-TT encoding
const PRE_MATRAS = { 'െ': 's', 'േ': 't', 'ൈ': 'ss' };
const POST_MATRAS = {
  'ാ': 'm', 'ി': 'n', 'ീ': 'o', 'ു': 'p', 'ൂ': 'q', 'ൃ': 'r',
  'ൗ': 'u', 'ം': 'w', 'ഃ': 'x', '്': 'v',
};
const SPLIT_MATRAS = {
  'ൊ': ['s', 'm'],
  'ോ': ['t', 'm'],
  'ൌ': ['s', 'u'],
  'ൗ': ['', 'u'],
};

const CONJUNCT_KEYS = Object.keys(CONSONANTS).sort((a, b) => b.length - a.length);

function unicodeToMltt(text) {
  let out = '';
  let i = 0;
  const s = String(text || '');
  while (i < s.length) {
    // Check chillus first
    let matched = false;
    for (const ch of Object.keys(CHILLUS)) {
      if (s.startsWith(ch, i)) {
        out += CHILLUS[ch];
        i += ch.length;
        matched = true;
        break;
      }
    }
    if (matched) continue;

    // Independent vowels
    const v = INDEP_VOWELS[s[i]];
    if (v) {
      out += v;
      i += 1;
      continue;
    }

    // Consonants & conjuncts (with optional following matra)
    let baseKey = null;
    for (const k of CONJUNCT_KEYS) {
      if (s.startsWith(k, i)) {
        baseKey = k;
        break;
      }
    }
    if (baseKey) {
      const baseCode = CONSONANTS[baseKey];
      let j = i + baseKey.length;
      const next = s[j];
      if (next && PRE_MATRAS[next]) {
        out += PRE_MATRAS[next] + baseCode;
        i = j + 1;
      } else if (next && SPLIT_MATRAS[next]) {
        const [pre, post] = SPLIT_MATRAS[next];
        out += pre + baseCode + post;
        i = j + 1;
      } else if (next && POST_MATRAS[next]) {
        out += baseCode + POST_MATRAS[next];
        i = j + 1;
      } else {
        out += baseCode;
        i = j;
      }
      continue;
    }

    if (POST_MATRAS[s[i]]) {
      out += POST_MATRAS[s[i]];
      i += 1;
      continue;
    }

    out += s[i];
    i += 1;
  }
  return out;
}

function escapeRtf(str) {
  let res = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (str[i] === '\\' || str[i] === '{' || str[i] === '}') {
      res += '\\' + str[i];
    } else if (code > 127) {
      res += `\\u${code}?`;
    } else {
      res += str[i];
    }
  }
  return res;
}

function writeMlttRtf(title, text, outPath) {
  const fs = require('fs');
  const lines = String(text || '').split('\n');
  const paras = [`{\\pard\\qc\\b\\fs32 ${escapeRtf(unicodeToMltt(title))}\\par}`, `{\\pard\\par}`];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('# ')) {
      paras.push(`{\\pard\\sb160\\sa120\\b\\fs28 ${escapeRtf(unicodeToMltt(line.slice(2).trim()))}\\par}`);
    } else if (line.startsWith('<u>') && line.endsWith('</u>')) {
      paras.push(`{\\pard\\sa160\\i\\fs22 ${escapeRtf(unicodeToMltt(line.slice(3, -4).trim()))}\\par}`);
    } else {
      const bm = /^\*\*(.+?):\*\*\s*(.*)$/.exec(line);
      if (bm) {
        paras.push(`{\\pard\\qj\\sl360\\slmult1\\sa120 {\\b ${escapeRtf(unicodeToMltt(bm[1] + ': '))}}${escapeRtf(unicodeToMltt(bm[2]))}\\par}`);
      } else {
        paras.push(`{\\pard\\qj\\sl360\\slmult1\\sa120 ${escapeRtf(unicodeToMltt(line.replace(/\*\*/g, '')))}\\par}`);
      }
    }
  }
  const rtf = `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0\\fnil\\fcharset0 ML-TTKarthika;}{\\f1\\fnil\\fcharset0 Nirmala UI;}}\\paperw11906\\paperh16838\\margl1440\\margr1440\\margt1440\\margb1440\\f0\\fs24\n${paras.join('\n')}\n}`;
  fs.writeFileSync(outPath, rtf, 'utf-8');
}

module.exports = { unicodeToMltt, writeMlttRtf };
