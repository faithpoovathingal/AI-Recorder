/* =====================================================================
 * AI Recorder Website — Motion, Adaptive Pill Nav & Interactive Sandbox
 * Zero tracking, zero cookies, honors prefers-reduced-motion
 * ===================================================================== */
(function () {
  const REPO = 'faithpoovathingal/AI-Recorder';
  const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // 1. Pause animations accessibility toggle
  const setMotionPaused = (paused) => {
    document.body.classList.toggle('motion-paused', paused);
    document.querySelectorAll('[data-motion-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(paused));
      const lbl = btn.querySelector('.m-lbl');
      if (lbl) lbl.textContent = paused ? 'Resume animations' : 'Pause animations';
    });
    try { localStorage.setItem('air-motion-paused', paused ? '1' : '0'); } catch {}
  };
  let initPaused = reduceMotion;
  try {
    const saved = localStorage.getItem('air-motion-paused');
    if (saved === '1') initPaused = true;
    else if (saved === '0' && !reduceMotion) initPaused = false;
  } catch {}
  setMotionPaused(initPaused);
  document.querySelectorAll('[data-motion-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => setMotionPaused(!document.body.classList.contains('motion-paused')));
  });

  // 2. Blur-Fade Scroll Reveals
  const revealEls = document.querySelectorAll('.blur-reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const revIo = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in-view');
          revIo.unobserve(e.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach((el) => revIo.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('in-view'));
  }

  // 3. Adaptive Floating Pill Navbar Polarity + Scroll Progress + Hero Scroll Scale
  const pillNav = document.getElementById('pill-nav');
  const progressBar = document.getElementById('pill-progress');
  const heroSheet = document.getElementById('hero-sheet');
  const darkZones = Array.from(document.querySelectorAll('[data-nav-polarity="dark"]'));
  const lightZones = Array.from(document.querySelectorAll('[data-nav-polarity="light"]'));

  function updateScrollEffects() {
    const y = window.scrollY || 0;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    if (progressBar) {
      progressBar.style.width = `${Math.min(100, (y / maxScroll) * 100).toFixed(2)}%`;
    }
    // Hero smooth scale-down into obsidian studio
    if (heroSheet && !document.body.classList.contains('motion-paused') && !reduceMotion) {
      const h = heroSheet.offsetHeight || 900;
      const p = Math.min(1, Math.max(0, y / (h * 0.9)));
      const scale = 1 - p * 0.045;
      const rad = window.innerWidth < 640 ? 28 + p * 12 : 44 + p * 14;
      heroSheet.style.transform = `scale(${scale.toFixed(4)})`;
      heroSheet.style.borderBottomLeftRadius = `${rad.toFixed(1)}px`;
      heroSheet.style.borderBottomRightRadius = `${rad.toFixed(1)}px`;
    } else if (heroSheet) {
      heroSheet.style.transform = '';
    }
    // Adaptive navbar polarity
    if (pillNav && (darkZones.length || lightZones.length)) {
      const probeY = 42;
      let polarity = pillNav.dataset.defaultPolarity || 'light';
      const allZones = [...lightZones.map(el => ({ el, p: 'light' })), ...darkZones.map(el => ({ el, p: 'dark' }))];
      for (const z of allZones) {
        const r = z.el.getBoundingClientRect();
        if (r.top <= probeY && r.bottom >= probeY) {
          polarity = z.p;
          break;
        }
      }
      pillNav.classList.toggle('on-dark', polarity === 'dark');
    }
  }
  window.addEventListener('scroll', () => requestAnimationFrame(updateScrollEffects), { passive: true });
  window.addEventListener('resize', () => requestAnimationFrame(updateScrollEffects), { passive: true });
  updateScrollEffects();

  // 4. Mobile drawer
  const menuBtn = document.getElementById('pill-menu-btn');
  const drawer = document.getElementById('mobile-drawer');
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', () => {
      const open = drawer.hasAttribute('hidden');
      if (open) drawer.removeAttribute('hidden');
      else drawer.setAttribute('hidden', '');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    drawer.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
      drawer.setAttribute('hidden', '');
      menuBtn.setAttribute('aria-expanded', 'false');
    }));
  }

  // 5. Hero Interactive Stage Switcher
  document.querySelectorAll('.stage-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const id = tab.dataset.stage;
      document.querySelectorAll('.stage-tab').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.stage-frame').forEach((f) => f.classList.toggle('active', f.id === `stage-${id}`));
    });
  });

  // 6. Interactive Sandbox Tabs
  document.querySelectorAll('.sb-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const id = tab.dataset.sb;
      document.querySelectorAll('.sb-tab').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.sb-panel').forEach((p) => p.classList.toggle('active', p.id === `sb-${id}`));
      if (id === 'editor') drawSandboxWave();
    });
  });

  // 6a. Sandbox: Synced Waveform & Segments Player
  const waveCanvas = document.getElementById('sb-wave-canvas');
  const sbScrub = document.getElementById('sb-scrub');
  const sbPlay = document.getElementById('sb-play');
  const sbClock = document.getElementById('sb-clock');
  const sbSegs = Array.from(document.querySelectorAll('.sb-seg'));
  const SB_DUR = 48;
  let sbTime = 9;
  let sbPlaying = false;
  let sbTimer = null;
  const waveHeights = Array.from({ length: 64 }, (_, i) => 0.18 + 0.72 * Math.abs(Math.sin(i * 0.42) * Math.cos(i * 0.17)) + (i % 7 === 0 ? 0.18 : 0));

  function fmtSec(s) {
    const t = Math.max(0, Math.floor(s));
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  }
  function drawSandboxWave() {
    if (!waveCanvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = waveCanvas.getBoundingClientRect();
    if (!rect.width) return;
    waveCanvas.width = Math.round(rect.width * dpr);
    waveCanvas.height = Math.round(rect.height * dpr);
    const ctx = waveCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    const n = waveHeights.length;
    const gap = 3;
    const bw = Math.max(2, (rect.width - gap * (n - 1)) / n);
    const frac = sbTime / SB_DUR;
    for (let i = 0; i < n; i++) {
      const h = Math.max(6, Math.min(1, waveHeights[i]) * rect.height * 0.88);
      const x = i * (bw + gap);
      ctx.fillStyle = (i / n) <= frac ? '#B69DFF' : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, (rect.height - h) / 2, bw, h, bw / 2);
      else ctx.rect(x, (rect.height - h) / 2, bw, h);
      ctx.fill();
    }
    const px = frac * rect.width;
    ctx.fillStyle = '#5FD6A5';
    ctx.fillRect(px - 1, 0, 2, rect.height);
  }
  function setSbTime(t) {
    sbTime = Math.max(0, Math.min(SB_DUR, t));
    if (sbScrub) sbScrub.value = String(sbTime);
    if (sbClock) sbClock.textContent = `${fmtSec(sbTime)} / ${fmtSec(SB_DUR)}`;
    let activeIdx = 0;
    sbSegs.forEach((el, idx) => {
      const st = Number(el.dataset.start || 0);
      if (sbTime >= st) activeIdx = idx;
    });
    sbSegs.forEach((el, idx) => el.classList.toggle('active', idx === activeIdx));
    drawSandboxWave();
  }
  sbScrub?.addEventListener('input', (e) => setSbTime(Number(e.target.value)));
  sbSegs.forEach((el) => el.addEventListener('click', () => setSbTime(Number(el.dataset.start || 0))));
  waveCanvas?.addEventListener('click', (e) => {
    const r = waveCanvas.getBoundingClientRect();
    setSbTime(((e.clientX - r.left) / r.width) * SB_DUR);
  });
  sbPlay?.addEventListener('click', () => {
    sbPlaying = !sbPlaying;
    sbPlay.textContent = sbPlaying ? '❚❚' : '▶';
    if (sbPlaying) {
      sbTimer = setInterval(() => {
        if (sbTime >= SB_DUR) setSbTime(0);
        else setSbTime(sbTime + 0.5);
      }, 500);
    } else {
      clearInterval(sbTimer);
    }
  });
  setSbTime(9);
  window.addEventListener('resize', drawSandboxWave);

  // 6b. Sandbox: AI Rewrite Shimmer Simulator
  const rwBtn = document.getElementById('rw-run-btn');
  const rwRevert = document.getElementById('rw-revert-btn');
  const rwBox = document.getElementById('rw-box');
  const rwState = document.getElementById('rw-state-lbl');
  const RW_BEFORE = '"Uh, so yeah, we arrived in Kochi in 1964, right? My father, he had a small spice warehouse near Mattancherry jetty... we used to wake up at five in the morning when the first steamer blew its horn, and everybody helped load the black pepper sacks before the monsoon clouds rolled in."';
  const RW_AFTER = 'We arrived in Kochi in 1964, where my father kept a small spice warehouse beside the Mattancherry jetty. Every morning at five, the first steamer\'s horn woke the neighborhood, and everyone worked side by side loading sacks of black pepper before the monsoon clouds rolled in.';
  let rwBusy = false;
  rwBtn?.addEventListener('click', () => {
    if (!rwBox || rwBusy) return;
    rwBusy = true;
    rwBox.classList.add('shimmer');
    if (rwState) rwState.textContent = 'Polishing with zero omissions…';
    setTimeout(() => {
      rwBox.classList.remove('shimmer');
      rwBox.textContent = RW_AFTER;
      if (rwState) rwState.textContent = 'Rewritten · All facts preserved (1964, Kochi, Mattancherry, 5 AM, pepper, monsoon)';
      rwBusy = false;
    }, 1050);
  });
  rwRevert?.addEventListener('click', () => {
    if (!rwBox) return;
    rwBox.classList.remove('shimmer');
    rwBox.textContent = RW_BEFORE;
    if (rwState) rwState.textContent = 'Reverted to original first transcription';
  });

  // 6c. Sandbox: 11-Language Phonetic Keyboard Switcher
  const PH_DATA = {
    ml: { kb: 'Manglish', latin: 'namaskaram', native: 'നമസ്കാരം', note: 'Malayalam · India — proper Unicode chillus (ൻ, ർ, ൽ, ൾ, ൺ)' },
    hi: { kb: 'Hinglish', latin: 'namaste', native: 'नमस्ते', note: 'Hindi · India — automatic Devanagari orthography' },
    ta: { kb: 'Tanglish', latin: 'vanakkam', native: 'வணக்கம்', note: 'Tamil · India — crisp Tamil Unicode script' },
    te: { kb: 'Tenglish', latin: 'namaskaram', native: 'నమస్కారం', note: 'Telugu · India — natural Telugu spelling' },
    kn: { kb: 'Kanglish', latin: 'namaskara', native: 'ನಮಸ್ಕಾರ', note: 'Kannada · India — standard Kannada Unicode' },
    bn: { kb: 'Banglish', latin: 'nomoshkar', native: 'নমস্কার', note: 'Bengali · India — clean Bengali script' },
    gu: { kb: 'Gujlish', latin: 'namaste', native: 'નમસ્તે', note: 'Gujarati · India — native Gujarati script' },
    zh: { kb: 'Pinyin', latin: 'nihao', native: '你好', note: 'Chinese (Simplified) · China — live Pinyin conversion' },
    ja: { kb: 'Romaji', latin: 'konnichiwa', native: 'こんにちは', note: 'Japanese · Japan — natural Kana & Kanji' },
    ar: { kb: 'Arabizi', latin: 'marhaba', native: 'مرحبا', note: 'Arabic · Middle East — right-to-left Arabic script' },
    ru: { kb: 'Translit', latin: 'privet', native: 'Привет', note: 'Russian · Russia — instant Cyrillic conversion' },
  };
  document.querySelectorAll('.ph-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const d = PH_DATA[chip.dataset.lang];
      if (!d) return;
      document.querySelectorAll('.ph-chip').forEach((c) => c.classList.toggle('active', c === chip));
      const lin = document.getElementById('ph-latin');
      const nat = document.getElementById('ph-native');
      const kb = document.getElementById('ph-kb-badge');
      const nt = document.getElementById('ph-note');
      if (nat) { nat.style.opacity = '0'; nat.style.transform = 'translateY(8px)'; }
      setTimeout(() => {
        if (lin) lin.textContent = d.latin;
        if (nat) { nat.textContent = d.native; nat.style.opacity = '1'; nat.style.transform = 'translateY(0)'; }
        if (kb) kb.textContent = `${d.kb}: ON`;
        if (nt) nt.textContent = d.note;
      }, 110);
    });
  });

  // 6d. Sandbox: Book Studio Live Preview
  const bkPage = document.getElementById('bk-page');
  const bkSize = document.getElementById('bk-size');
  const bkPad = document.getElementById('bk-pad');
  const bkSizeVal = document.getElementById('bk-size-val');
  const bkPadVal = document.getElementById('bk-pad-val');
  bkSize?.addEventListener('input', (e) => {
    const v = e.target.value;
    if (bkPage) bkPage.style.fontSize = `${v}px`;
    if (bkSizeVal) bkSizeVal.textContent = `${v}px`;
  });
  bkPad?.addEventListener('input', (e) => {
    const v = e.target.value;
    if (bkPage) bkPage.style.padding = `${v}px`;
    if (bkPadVal) bkPadVal.textContent = `${v}px`;
  });
  document.querySelectorAll('.bk-theme-btn').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.bk-theme-btn').forEach((x) => x.classList.toggle('active', x === b));
      if (bkPage) bkPage.className = `bk-page ${b.dataset.bkt || ''}`;
    });
  });

  // 7. Horizontal Carousel + Progress Rail
  const carTrack = document.getElementById('car-track');
  const carFill = document.getElementById('car-fill');
  const updateCarProgress = () => {
    if (!carTrack || !carFill) return;
    const max = Math.max(1, carTrack.scrollWidth - carTrack.clientWidth);
    const pct = Math.min(100, Math.max(18, ((carTrack.scrollLeft / max) * 82) + 18));
    carFill.style.width = `${pct.toFixed(1)}%`;
  };
  carTrack?.addEventListener('scroll', updateCarProgress, { passive: true });
  document.getElementById('car-prev')?.addEventListener('click', () => carTrack?.scrollBy({ left: -360, behavior: 'smooth' }));
  document.getElementById('car-next')?.addEventListener('click', () => carTrack?.scrollBy({ left: 360, behavior: 'smooth' }));
  updateCarProgress();

  // 8. Unified Download Segmented Toggle
  const DL_STATE = {
    ver: 'v1.2.0',
    assets: {
      mac:     { title: 'macOS (Universal)', size: '234 MB', note: 'DMG installer for Apple Silicon & Intel Macs. Right-click → Open once on first launch, then updates apply silently.', cta: 'Download .dmg', url: 'https://github.com/faithpoovathingal/AI-Recorder/releases/download/v1.2.0/AIRecorderCompanion-1.2.0-mac.dmg', alt: 'Or download .pkg installer →', altUrl: 'https://github.com/faithpoovathingal/AI-Recorder/releases/download/v1.2.0/AIRecorderCompanion-1.2.0-mac.pkg' },
      windows: { title: 'Windows PC (x64)', size: '184 MB', note: 'NSIS setup installer with Start Menu shortcut, Desktop icon, and silent background auto-updates.', cta: 'Download .exe', url: 'https://github.com/faithpoovathingal/AI-Recorder/releases/download/v1.2.0/AIRecorderCompanion-Setup-1.2.0.exe', alt: 'Browse all GitHub releases →', altUrl: 'https://github.com/faithpoovathingal/AI-Recorder/releases' },
      android: { title: 'Android (APK)', size: '52 MB', note: 'Sideload APK with M3 Expressive UI, live waveform recorder, Scan & OCR, Share-to-Import, and TinyASR offline engine.', cta: 'Download .apk', url: 'https://github.com/faithpoovathingal/AI-Recorder/releases/download/v1.2.0/AIRecorder-1.2.0.apk', alt: 'View release notes →', altUrl: 'changelog/' },
      web:     { title: 'Web App (PWA)', size: '0 MB', note: 'Runs directly in Safari, Chrome, Edge, or Brave on iPhone, iPad & Desktop. Installable to Home Screen with local-only keys.', cta: 'Launch Web App', url: 'app/', alt: 'Read full feature guide →', altUrl: 'blog/' },
    },
  };
  let curDlPlatform = 'mac';
  function renderDlCard(key) {
    curDlPlatform = key;
    const d = DL_STATE.assets[key];
    if (!d) return;
    document.querySelectorAll('.dl-seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.dl === key));
    const t = document.getElementById('dl-platform-title');
    const s = document.getElementById('dl-platform-size');
    const n = document.getElementById('dl-platform-note');
    const btn = document.getElementById('dl-primary-cta');
    const alt = document.getElementById('dl-alt-link');
    if (t) t.textContent = d.title;
    if (s) s.textContent = d.size;
    if (n) n.textContent = d.note;
    if (btn) { btn.textContent = `${d.cta} · ${DL_STATE.ver}`; btn.href = d.url; }
    if (alt) { alt.textContent = d.alt; alt.href = d.altUrl; }
  }
  document.querySelectorAll('.dl-seg-btn').forEach((b) => b.addEventListener('click', () => renderDlCard(b.dataset.dl)));
  renderDlCard(/Win/i.test(navigator.platform) ? 'windows' : /Android/i.test(navigator.userAgent) ? 'android' : 'mac');

  // 9. Lightbox
  const lb = document.getElementById('lightbox');
  const lbImg = document.getElementById('lightbox-img');
  const lbCap = document.getElementById('lightbox-caption');
  const closeLb = () => { if (lb) lb.setAttribute('hidden', ''); if (lbImg) lbImg.src = ''; };
  document.querySelectorAll('.zoomable').forEach((img) => {
    img.addEventListener('click', () => {
      if (!lb || !lbImg) return;
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt || '';
      if (lbCap) lbCap.textContent = img.alt || '';
      lb.removeAttribute('hidden');
    });
  });
  document.getElementById('lightbox-close')?.addEventListener('click', closeLb);
  lb?.addEventListener('click', (e) => { if (e.target === lb) closeLb(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLb(); });

  // 10. Live GitHub Release Version & Asset Hydration
  fetch(RELEASE_API)
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((rel) => {
      const tag = rel.tag_name || 'v1.2.0';
      DL_STATE.ver = tag;
      document.querySelectorAll('.js-live-ver').forEach((el) => { el.textContent = tag; });
      const assets = Array.isArray(rel.assets) ? rel.assets : [];
      const find = (re) => assets.find((a) => re.test(a.name || ''));
      const mb = (a) => (a?.size ? `${(a.size / (1024 * 1024)).toFixed(0)} MB` : null);
      const dmg = find(/\.dmg$/i), pkg = find(/\.pkg$/i), exe = find(/\.exe$/i), apk = find(/\.apk$/i);
      if (dmg) { DL_STATE.assets.mac.url = dmg.browser_download_url; DL_STATE.assets.mac.size = mb(dmg) || DL_STATE.assets.mac.size; }
      if (pkg) { DL_STATE.assets.mac.altUrl = pkg.browser_download_url; }
      if (exe) { DL_STATE.assets.windows.url = exe.browser_download_url; DL_STATE.assets.windows.size = mb(exe) || DL_STATE.assets.windows.size; }
      if (apk) { DL_STATE.assets.android.url = apk.browser_download_url; DL_STATE.assets.android.size = mb(apk) || DL_STATE.assets.android.size; }
      renderDlCard(curDlPlatform);
      if (rel.published_at) {
        const dt = new Date(rel.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
        const meta = document.getElementById('dl-release-date');
        if (meta) meta.textContent = `Latest release ${tag} · Published ${dt} · Zero bundled keys`;
      }
    })
    .catch(() => {});
})();
