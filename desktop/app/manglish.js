// Intelligent Manglish transliteration: phonetic English letters → Malayalam script.
// Supports both single-best conversion and multi-candidate ranking (like Gboard / Google Input Tools).
(function () {
  'use strict';

  const WORDS = {
    namaskaram: 'നമസ്കാരം', namasthe: 'നമസ്തേ', nanni: 'നന്ദി', entha: 'എന്താ', enth: 'എന്ത്',
    enthu: 'എന്തു', enthina: 'എന്തിനാ', enthinu: 'എന്തിനു', enthukond: 'എന്തുകൊണ്ട്',
    evide: 'എവിടെ', evideya: 'എവിടെയാ', eppol: 'എപ്പോൾ', eppo: 'എപ്പോ',
    ippol: 'ഇപ്പോൾ', ippo: 'ഇപ്പോ', appol: 'അപ്പോൾ', appo: 'അപ്പോ',
    athu: 'അത്', atha: 'അതാ', ithu: 'ഇത്', itha: 'ഇതാ', avar: 'അവർ', ivar: 'ഇവർ',
    avan: 'അവൻ', aval: 'അവൾ', ivan: 'ഇവൻ', ival: 'ഇവൾ',
    njan: 'ഞാൻ', njn: 'ഞാൻ', nammal: 'നമ്മൾ', njangal: 'ഞങ്ങൾ',
    ninak: 'നിനക്ക്', ninakku: 'നിനക്ക്', enik: 'എനിക്ക്', enikku: 'എനിക്ക്',
    avarkku: 'അവർക്ക്', namukku: 'നമുക്ക്',
    enthokke: 'എന്തൊക്കെ', sugam: 'സുഖം', sukam: 'സുഖം', sugamano: 'സുഖമാണോ',
    aanu: 'ആണ്', aane: 'ആണ്', aano: 'ആണോ', aayirunnu: 'ആയിരുന്നു', aakum: 'ആകും',
    undu: 'ഉണ്ട്', undo: 'ഉണ്ടോ', undayirunnu: 'ഉണ്ടായിരുന്നു',
    illa: 'ഇല്ല', illallo: 'ഇല്ലല്ലോ', illathe: 'ഇല്ലാതെ', alle: 'അല്ലേ', alla: 'അല്ല',
    venam: 'വേണം', veno: 'വേണോ', venda: 'വേണ്ട',
    povam: 'പോവാം', pokam: 'പോകാം', pokunnu: 'പോകുന്നു', poyi: 'പോയി', pokum: 'പോകും',
    varu: 'വരൂ', varunnu: 'വരുന്നു', vannu: 'വന്നു', varam: 'വരാം', varum: 'വരും',
    cheythu: 'ചെയ്തു', cheyyu: 'ചെയ്യൂ', cheyyunnu: 'ചെയ്യുന്നു', cheyyam: 'ചെയ്യാം', cheyy: 'ചെയ്യ്',
    parayu: 'പറയൂ', parayunnu: 'പറയുന്നു', paranju: 'പറഞ്ഞു', parayam: 'പറയാം', paray: 'പറയ്',
    kshemam: 'ക്ഷേമം', vishesham: 'വിശേഷം', vishesh: 'വിശേഷ്',
    malayalam: 'മലയാളം', kerala: 'കേരളം', keralam: 'കേരളം', india: 'ഇന്ത്യ',
    chiri: 'ചിരി', chirikkunnu: 'ചിരിക്കുന്നു', veedu: 'വീട്', per: 'പേർ', peru: 'പേര്',
    koode: 'കൂടെ', vazhi: 'വഴി', ivide: 'ഇവിടെ', avide: 'അവിടെ',
    ningal: 'നിങ്ങൾ', ningalude: 'നിങ്ങളുടെ', ente: 'എന്റെ', ninte: 'നിന്റെ',
    nammude: 'നമ്മുടെ', avarude: 'അവരുടെ',
    athe: 'അതെ', athre: 'അത്രേ', sherikkum: 'ശരിക്കും', sheri: 'ശരി', sari: 'ശരി',
    ellam: 'എല്ലാം', ellarum: 'എല്ലാരും', ellavarum: 'എല്ലാവരും',
    chila: 'ചില', chilappol: 'ചിലപ്പോൾ', pala: 'പല', oru: 'ഒരു', randu: 'രണ്ട്',
    moonnu: 'മൂന്ന്', naalu: 'നാല്', anju: 'അഞ്ച്', aaru: 'ആറ്', ezhu: 'ഏഴ്', ettu: 'എട്ട്', onpathu: 'ഒൻപത്', pathu: 'പത്ത്',
    kaaryam: 'കാര്യം', karyam: 'കാര്യം', samayam: 'സമയം', neram: 'നേരം',
    kavitha: 'കവിത', kadha: 'കഥ', paattu: 'പാട്ട്', cinema: 'സിനിമ',
    pusthakam: 'പുസ്തകം', pustakam: 'പുസ്തകം', vidyarthi: 'വിദ്യാർത്ഥി',
    adhyapakan: 'അധ്യാപകൻ', adhyapika: 'അധ്യാപിക',
    choll: 'ചൊല്ല്', kazhiy: 'കഴിയ്', kazhikk: 'കഴിക്ക്', kazhinju: 'കഴിഞ്ഞു', kazhiyum: 'കഴിയും',
    thayyar: 'തയ്യാർ', thudang: 'തുടങ്ങ്', thudangi: 'തുടങ്ങി',
    niranja: 'നിറഞ്ഞ', ninn: 'നിന്ന്', ninna: 'നിന്ന', ninnu: 'നിന്നു',
    ullath: 'ഉള്ളത്', ullil: 'ഉള്ളിൽ', mathram: 'മാത്രം', kooduthal: 'കൂടുതൽ',
    valiya: 'വലിയ', cheriya: 'ചെറിയ', puthiya: 'പുതിയ', pazhaya: 'പഴയ',
    nalla: 'നല്ല', mosham: 'മോശം', valare: 'വളരെ', kurachu: 'കുറച്ച്',
    pinne: 'പിന്നെ', pakshe: 'പക്ഷേ', athukond: 'അതുകൊണ്ട്', athukondu: 'അതുകൊണ്ട്',
    ennal: 'എന്നാൽ', enikku: 'എനിക്ക്', kittum: 'കിട്ടും', kitti: 'കിട്ടി',
    nokku: 'നോക്കൂ', nokkam: 'നോക്കാം', nokki: 'നോക്കി',
    kelkku: 'കേൾക്കൂ', kettu: 'കേട്ടു', kekkunnu: 'കേൾക്കുന്നു',
    manassilayi: 'മനസ്സിലായി', manasilayi: 'മനസ്സിലായി', ariyam: 'അറിയാം', ariyilla: 'അറിയില്ല',
    sneham: 'സ്നേഹം', santhosham: 'സന്തോഷം', dukham: 'ദുഃഖം', vishamam: 'വിഷമം',
    inna: 'ഇന്ന്', innu: 'ഇന്ന്', naale: 'നാളെ', innale: 'ഇന്നലെ',
    raavile: 'രാവിലെ', vaikitt: 'വൈകിട്ട്', raathri: 'രാത്രി', divasam: 'ദിവസം',
    aalkkar: 'ആൾക്കാർ', aalukal: 'ആളുകൾ', aal: 'ആൾ',
    suhruth: 'സുഹൃത്ത്', kudumbam: 'കുടുംബം', amma: 'അമ്മ', achan: 'അച്ഛൻ',
    makkal: 'മക്കൾ', makan: 'മകൻ', makal: 'മകൾ', chettan: 'ചേട്ടൻ', chechi: 'ചേച്ചി',
    aniyan: 'അനിയൻ', aniyathi: 'അനിയത്തി',
  };

  // Alternative spellings for ambiguous phonetic words
  const ALT_WORDS = {
    sari: ['ശരി', 'സരി'],
    sheri: ['ശരി', 'ഷേരി'],
    nalla: ['നല്ല', 'നള്ള'],
    kooduthal: ['കൂടുതൽ', 'കുടുതൽ'],
    athu: ['അത്', 'അതു'],
    ithu: ['ഇത്', 'ഇതു'],
    enthu: ['എന്ത്', 'എന്തു'],
    innu: ['ഇന്ന്', 'ഇന്നു'],
    varum: ['വരും', 'വറൂം'],
    per: ['പേർ', 'പേര്', 'പെർ'],
    peru: ['പേര്', 'പെരു'],
    aane: ['ആണ്', 'ആണേ'],
    aanu: ['ആണ്', 'ആണു'],
  };

  const VIRAMA = '്';

  // Consonant clusters (longest match wins). Supports both lowercase & retroflex capitals (T, D, N, L, R).
  const CONS = {
    chh: 'ഛ', ksh: 'ക്ഷ', ngg: 'ങ്ക', ngk: 'ങ്ക', nth: 'ന്ത', ndh: 'ന്ധ',
    nj: 'ഞ', gn: 'ജ്ഞ', ng: 'ങ്ങ', nk: 'ങ്ക',
    kh: 'ഖ', gh: 'ഘ', ch: 'ച', jh: 'ഝ', ny: 'ഞ',
    tt: 'ട്ട', tth: 'ഠ', ddh: 'ഢ', ntr: 'ന്റ', ntt: 'ന്റ', nt: 'ന്റ',
    th: 'ത', dh: 'ധ', dd: 'ഡ', ph: 'ഫ', bh: 'ഭ',
    sh: 'ശ', ssh: 'ഷ', zh: 'ഴ', ss: 'സ്സ',
    T: 'ട', D: 'ഡ', N: 'ണ', L: 'ള', R: 'റ', S: 'ഷ',
    k: 'ക', g: 'ഗ', j: 'ജ', t: 'ട', d: 'ദ', n: 'ന',
    p: 'പ', b: 'ബ', m: 'മ', y: 'യ', r: 'ര', l: 'ല',
    v: 'വ', w: 'വ', s: 'സ', h: 'ഹ', f: 'ഫ', c: 'ക', q: 'ക',
  };

  const VOWELS = {
    aai: 'ായി', eai: 'േയി',
    aa: 'ാ', ee: 'ീ', ii: 'ീ', uu: 'ൂ', oo: 'ൂ',
    ai: 'ൈ', au: 'ൗ', ou: 'ൗ', ea: 'െ', oi: 'ൊയി',
    ae: 'േ', oa: 'ോ',
    a: '', i: 'ി', u: 'ു', e: 'െ', o: 'ൊ',
  };

  const VOWEL_INDEP = {
    aa: 'ആ', ee: 'ഈ', ii: 'ഈ', uu: 'ഊ', oo: 'ഊ', ai: 'ഐ', au: 'ഔ', ou: 'ഔ',
    ae: 'ഏ', oa: 'ഓ',
    a: 'അ', i: 'ഇ', u: 'ഉ', e: 'എ', o: 'ഒ',
  };

  const FINAL_CHILLU = {
    n: 'ൻ', m: 'ം', r: 'ർ', l: 'ൽ', L: 'ൾ', N: 'ൺ',
    nn: 'ൺ', ll: 'ൽ', rr: 'ർ', zh: 'ൾ',
  };

  function isVowelCh(c) {
    return /[aeiou]/i.test(c);
  }

  function matchAt(table, word, i) {
    // Check case-sensitive keys first (for T, D, N, L, R, S), then lowercase
    for (const key of table.__keys) {
      if (/[A-Z]/.test(key)) {
        if (word.startsWith(key, i)) return key;
      } else {
        if (word.toLowerCase().startsWith(key, i)) return key;
      }
    }
    return null;
  }

  function prep(table) {
    table.__keys = Object.keys(table)
      .filter(k => !k.startsWith('__'))
      .sort((a, b) => b.length - a.length);
  }
  prep(CONS); prep(VOWELS); prep(VOWEL_INDEP);

  function translitWord(word, opts = {}) {
    const lower = word.toLowerCase();
    if (!opts.skipDict && WORDS[lower]) return WORDS[lower];
    if (!/[a-z]/i.test(word)) return word;

    let out = '';
    let i = 0;
    const n = word.length;
    let prevIsConsonant = false;

    while (i < n) {
      const ch = word[i];

      if (ch === 'x' && prevIsConsonant) {
        if (!out.endsWith(VIRAMA)) out += VIRAMA;
        prevIsConsonant = false;
        i += 1;
        continue;
      }

      const cKey = matchAt(CONS, word, i);
      if (cKey && !isVowelCh(word[i])) {
        const j = i + cKey.length;
        if (j >= n) {
          const chill = FINAL_CHILLU[cKey];
          if (chill !== undefined) {
            out += chill;
          } else {
            out += opts.finalVirama ? (CONS[cKey] + VIRAMA) : CONS[cKey];
          }
          prevIsConsonant = false;
          i = j;
          continue;
        }

        const vKey = matchAt(VOWELS, word, j);
        if (vKey) {
          // Word-final 'u' after consonant often maps to samvruthokaram (ു്) in Malayalam
          if (vKey === 'u' && j + 1 >= n && opts.finalSamvrutho) {
            out += CONS[cKey] + 'ു്';
          } else {
            out += CONS[cKey] + VOWELS[vKey];
          }
          prevIsConsonant = false;
          i = j + vKey.length;
          continue;
        }

        const cKey2 = matchAt(CONS, word, j);
        if (cKey2 && !isVowelCh(word[j]) && j + cKey2.length <= n) {
          const j2 = j + cKey2.length;
          const vKey2 = matchAt(VOWELS, word, j2);
          if (vKey2) {
            out += CONS[cKey] + VIRAMA + CONS[cKey2] + VOWELS[vKey2];
            i = j2 + vKey2.length;
            prevIsConsonant = false;
          } else if (j2 >= n) {
            out += CONS[cKey] + VIRAMA + CONS[cKey2];
            i = j2;
            prevIsConsonant = false;
          } else {
            out += CONS[cKey] + VIRAMA + CONS[cKey2] + VIRAMA;
            prevIsConsonant = true;
            i = j2;
          }
          continue;
        }

        out += CONS[cKey] + VIRAMA;
        prevIsConsonant = true;
        i = j;
        continue;
      }

      const vInd = matchAt(VOWEL_INDEP, word, i);
      if (vInd && (i === 0 || !prevIsConsonant)) {
        out += VOWEL_INDEP[vInd];
        prevIsConsonant = false;
        i += vInd.length;
        continue;
      }

      if (VOWEL_INDEP[ch.toLowerCase()]) {
        out += VOWEL_INDEP[ch.toLowerCase()];
        prevIsConsonant = false;
        i += 1;
        continue;
      }

      out += ch;
      prevIsConsonant = false;
      i += 1;
    }

    return out;
  }

  function getCandidates(word) {
    if (!word || !/[a-z]/i.test(word)) return [];
    const lower = word.toLowerCase();
    const seen = new Set();
    const list = [];
    const add = (w) => {
      if (w && !seen.has(w)) {
        seen.add(w);
        list.push(w);
      }
    };

    if (ALT_WORDS[lower]) {
      for (const w of ALT_WORDS[lower]) add(w);
    }
    add(translitWord(word));
    add(translitWord(word, { skipDict: true }));
    if (lower.endsWith('u')) {
      add(translitWord(word, { skipDict: true, finalSamvrutho: true }));
    }
    add(translitWord(word, { skipDict: true, finalVirama: true }));
    // Always offer keeping original English word as last option
    add(word);
    return list.slice(0, 6);
  }

  function chunkText(text) {
    return text.match(/([A-Za-z]+|[^A-Za-z]+)/g) || [];
  }

  globalThis.Manglish = {
    transliterate(text) {
      return chunkText(text).map(part =>
        /^[A-Za-z]+$/.test(part) ? translitWord(part) : part
      ).join('');
    },
    getCandidates,
    transliterateLastWord(text) {
      const m = text.match(/([A-Za-z]+)$/);
      if (!m) return null;
      const converted = translitWord(m[1]);
      if (converted === m[1]) return null;
      return {
        before: text.slice(0, text.length - m[1].length),
        latin: m[1],
        malayalam: converted,
        candidates: getCandidates(m[1]),
      };
    },
  };
})();
