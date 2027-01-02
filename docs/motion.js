/* AI Recorder Website — Minimal Motion, Adaptive Nav & Interactive Preview */
(function () {
  const REPO = 'faithpoovathingal/AI-Recorder';
  const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // Crisp subtle scroll reveals (no blur)
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const revIo = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('in-view'); revIo.unobserve(e.target); }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    revealEls.forEach((el) => revIo.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('in-view'));
  }

  // Adaptive floating pill navbar polarity
  const pillNav = document.getElementById('pill-nav');
  const zones = Array.from(document.querySelectorAll('[data-nav-polarity]')).map((el) => ({
    el,
    polarity: el.dataset.navPolarity,
  }));
  function updateNavPolarity() {
    if (!pillNav || !zones.length) return;
    const probeY = 40;
    let polarity = pillNav.dataset.defaultPolarity || 'light';
    for (const z of zones) {
      const r = z.el.getBoundingClientRect();
      if (r.top <= probeY && r.bottom >= probeY) { polarity = z.polarity; break; }
    }
    pillNav.classList.toggle('on-dark', polarity === 'dark');
  }
  window.addEventListener('scroll', () => requestAnimationFrame(updateNavPolarity), { passive: true });
  window.addEventListener('resize', () => requestAnimationFrame(updateNavPolarity), { passive: true });
  updateNavPolarity();

  // Mobile drawer
  const menuBtn = document.getElementById('pill-menu-btn');
  const drawer = document.getElementById('mobile-drawer');
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', () => {
      const open = drawer.hasAttribute('hidden');
      if (open) drawer.removeAttribute('hidden'); else drawer.setAttribute('hidden', '');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    drawer.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
      drawer.setAttribute('hidden', '');
      menuBtn.setAttribute('aria-expanded', 'false');
    }));
  }

  // Hero stage switcher
  document.querySelectorAll('.stage-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const id = tab.dataset.stage;
      document.querySelectorAll('.stage-tab').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.stage-frame').forEach((f) => f.classList.toggle('active', f.id === `stage-${id}`));
    });
  });

  // Sandbox tabs
  document.querySelectorAll('.sb-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const id = tab.dataset.sb;
      document.querySelectorAll('.sb-tab').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.sb-panel').forEach((p) => p.classList.toggle('active', p.id === `sb-${id}`));
      if (id === 'editor') drawSandboxWave();
    });
  });

  // Synced waveform & segments
  const waveCanvas = document.getElementById('sb-wave-canvas');
  const sbScrub = document.getElementById('sb-scrub');
  const sbPlay = document.getElementById('sb-play');
  const sbClock = document.getElementById('sb-clock');
  const sbSegs = Array.from(document.querySelectorAll('.sb-seg'));
  const SB_DUR = 48;
  let sbTime = 12;
  let sbPlaying = false;
  let sbTimer = null;
  const waveHeights = Array.from({ length: 64 }, (_, i) => 0.2 + 0.68 * Math.abs(Math.sin(i * 0.42) * Math.cos(i * 0.17)));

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
      const h = Math.max(6, Math.min(1, waveHeights[i]) * rect.height * 0.84);
      ctx.fillStyle = (i / n) <= frac ? '#7C6DF7' : 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(i * (bw + gap), (rect.height - h) / 2, bw, h, bw / 2);
      else ctx.rect(i * (bw + gap), (rect.height - h) / 2, bw, h);
      ctx.fill();
    }
  }
  function setSbTime(t) {
    sbTime = Math.max(0, Math.min(SB_DUR, t));
    if (sbScrub) sbScrub.value = String(sbTime);
    if (sbClock) sbClock.textContent = `${fmtSec(sbTime)} / ${fmtSec(SB_DUR)}`;
    let activeIdx = 0;
    sbSegs.forEach((el, idx) => { if (sbTime >= Number(el.dataset.start || 0)) activeIdx = idx; });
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
    if (sbPlaying) sbTimer = setInterval(() => setSbTime(sbTime >= SB_DUR ? 0 : sbTime + 0.5), 500);
    else clearInterval(sbTimer);
  });
  setSbTime(12);
  window.addEventListener('resize', drawSandboxWave);

  // AI Rewrite preview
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
    if (rwState) rwState.textContent = 'Rewriting…';
    setTimeout(() => {
      rwBox.classList.remove('shimmer');
      rwBox.textContent = RW_AFTER;
      if (rwState) rwState.textContent = 'Done. Every fact, date, and place kept.';
      rwBusy = false;
    }, 900);
  });
  rwRevert?.addEventListener('click', () => {
    if (!rwBox) return;
    rwBox.classList.remove('shimmer');
    rwBox.textContent = RW_BEFORE;
    if (rwState) rwState.textContent = 'Original transcription restored.';
  });

  // Phonetic keyboard preview
  const PH_DATA = {
    ml: { kb: 'Manglish', latin: 'namaskaram', native: 'നമസ്കാരം', note: 'Malayalam · India' },
    hi: { kb: 'Hinglish', latin: 'namaste', native: 'नमस्ते', note: 'Hindi · India' },
    ta: { kb: 'Tanglish', latin: 'vanakkam', native: 'வணக்கம்', note: 'Tamil · India' },
    te: { kb: 'Tenglish', latin: 'namaskaram', native: 'నమస్కారం', note: 'Telugu · India' },
    kn: { kb: 'Kanglish', latin: 'namaskara', native: 'ನಮಸ್ಕಾರ', note: 'Kannada · India' },
    bn: { kb: 'Banglish', latin: 'nomoshkar', native: 'নমস্কার', note: 'Bengali · India' },
    gu: { kb: 'Gujlish', latin: 'namaste', native: 'નમસ્તે', note: 'Gujarati · India' },
    zh: { kb: 'Pinyin', latin: 'nihao', native: '你好', note: 'Chinese · China' },
    ja: { kb: 'Romaji', latin: 'konnichiwa', native: 'こんにちは', note: 'Japanese · Japan' },
    ar: { kb: 'Arabizi', latin: 'marhaba', native: 'مرحبا', note: 'Arabic · Middle East' },
    ru: { kb: 'Translit', latin: 'privet', native: 'Привет', note: 'Russian · Russia' },
  };
  document.querySelectorAll('.ph-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const d = PH_DATA[chip.dataset.lang];
      if (!d) return;
      document.querySelectorAll('.ph-chip').forEach((c) => c.classList.toggle('active', c === chip));
      document.getElementById('ph-latin').textContent = d.latin;
      document.getElementById('ph-native').textContent = d.native;
      document.getElementById('ph-kb-badge').textContent = `${d.kb}: ON`;
      document.getElementById('ph-note').textContent = d.note;
    });
  });

  // Book Studio preview
  const bkPage = document.getElementById('bk-page');
  document.getElementById('bk-size')?.addEventListener('input', (e) => {
    if (bkPage) bkPage.style.fontSize = `${e.target.value}px`;
    document.getElementById('bk-size-val').textContent = `${e.target.value}px`;
  });
  document.getElementById('bk-pad')?.addEventListener('input', (e) => {
    if (bkPage) bkPage.style.padding = `${e.target.value}px`;
    document.getElementById('bk-pad-val').textContent = `${e.target.value}px`;
  });
  document.querySelectorAll('.bk-theme-btn').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.bk-theme-btn').forEach((x) => x.classList.toggle('active', x === b));
      if (bkPage) bkPage.className = `bk-page ${b.dataset.bkt || ''}`;
    });
  });

  // Carousel
  const carTrack = document.getElementById('car-track');
  const carFill = document.getElementById('car-fill');
  const updateCar = () => {
    if (!carTrack || !carFill) return;
    const max = Math.max(1, carTrack.scrollWidth - carTrack.clientWidth);
    carFill.style.width = `${Math.min(100, Math.max(20, (carTrack.scrollLeft / max) * 80 + 20)).toFixed(1)}%`;
  };
  carTrack?.addEventListener('scroll', updateCar, { passive: true });
  document.getElementById('car-prev')?.addEventListener('click', () => carTrack?.scrollBy({ left: -340, behavior: 'smooth' }));
  document.getElementById('car-next')?.addEventListener('click', () => carTrack?.scrollBy({ left: 340, behavior: 'smooth' }));
  updateCar();

  // Download toggle
  const DL = {
    ver: 'v1.2.0',
    assets: {
      mac:     { title: 'macOS', size: '234 MB', note: 'Universal DMG for Apple Silicon and Intel. Right-click → Open once on first launch; updates apply in place after.', cta: 'Download .dmg', url: 'https://github.com/faithpoovathingal/AI-Recorder/releases/download/v1.2.0/AIRecorderCompanion-1.2.0-mac.dmg', alt: 'Download .pkg instead', altUrl: 'https://github.com/faithpoovathingal/AI-Recorder/releases/download/v1.2.0/AIRecorderCompanion-1.2.0-mac.pkg' },
      windows: { title: 'Windows', size: '184 MB', note: '64-bit setup installer with shortcuts and background auto-updates.', cta: 'Download .exe', url: 'https://github.com/faithpoovathingal/AI-Recorder/releases/download/v1.2.0/AIRecorderCompanion-Setup-1.2.0.exe', alt: 'All releases on GitHub', altUrl: 'https://github.com/faithpoovathingal/AI-Recorder/releases' },
      android: { title: 'Android', size: '52 MB', note: 'Direct APK install with recorder, Scan & OCR, Share-to-Import, and TinyASR offline mode.', cta: 'Download .apk', url: 'https://github.com/faithpoovathingal/AI-Recorder/releases/download/v1.2.0/AIRecorder-1.2.0.apk', alt: 'Read changelog', altUrl: 'changelog/' },
      web:     { title: 'Web App', size: 'No install', note: 'Runs in Safari, Chrome, Edge, or Brave on phone and desktop. Keys stay in browser localStorage.', cta: 'Open Web App', url: 'app/', alt: 'Read the guide', altUrl: 'blog/' },
    },
  };
  let curDl = 'mac';
  function renderDl(k) {
    curDl = k;
    const d = DL.assets[k];
    const titleEl = document.getElementById('dl-platform-title');
    if (!d || !titleEl) return;
    document.querySelectorAll('.dl-seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.dl === k));
    titleEl.textContent = d.title;
    document.getElementById('dl-platform-size').textContent = d.size;
    document.getElementById('dl-platform-note').textContent = d.note;
    const btn = document.getElementById('dl-primary-cta');
    btn.textContent = k === 'web' ? d.cta : `${d.cta} · ${DL.ver}`;
    btn.href = d.url;
    const alt = document.getElementById('dl-alt-link');
    alt.textContent = d.alt;
    alt.href = d.altUrl;
  }
  document.querySelectorAll('.dl-seg-btn').forEach((b) => b.addEventListener('click', () => renderDl(b.dataset.dl)));
  renderDl(/Win/i.test(navigator.platform) ? 'windows' : /Android/i.test(navigator.userAgent) ? 'android' : 'mac');

  // Lightbox
  const lb = document.getElementById('lightbox');
  const lbImg = document.getElementById('lightbox-img');
  const lbCap = document.getElementById('lightbox-caption');
  const closeLb = () => { if (lb) lb.setAttribute('hidden', ''); if (lbImg) lbImg.src = ''; };
  document.querySelectorAll('.zoomable').forEach((img) => img.addEventListener('click', () => {
    if (!lb || !lbImg) return;
    lbImg.src = img.currentSrc || img.src;
    if (lbCap) lbCap.textContent = img.alt || '';
    lb.removeAttribute('hidden');
  }));
  document.getElementById('lightbox-close')?.addEventListener('click', closeLb);
  lb?.addEventListener('click', (e) => { if (e.target === lb) closeLb(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLb(); });

  // Hydrate latest GitHub release
  fetch(RELEASE_API)
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((rel) => {
      const tag = rel.tag_name || 'v1.2.0';
      DL.ver = tag;
      document.querySelectorAll('.js-live-ver').forEach((el) => { el.textContent = tag; });
      const assets = Array.isArray(rel.assets) ? rel.assets : [];
      const find = (re) => assets.find((a) => re.test(a.name || ''));
      const mb = (a) => (a?.size ? `${(a.size / (1024 * 1024)).toFixed(0)} MB` : null);
      const dmg = find(/\.dmg$/i), pkg = find(/\.pkg$/i), exe = find(/\.exe$/i), apk = find(/\.apk$/i);
      if (dmg) { DL.assets.mac.url = dmg.browser_download_url; DL.assets.mac.size = mb(dmg) || DL.assets.mac.size; }
      if (pkg) DL.assets.mac.altUrl = pkg.browser_download_url;
      if (exe) { DL.assets.windows.url = exe.browser_download_url; DL.assets.windows.size = mb(exe) || DL.assets.windows.size; }
      if (apk) { DL.assets.android.url = apk.browser_download_url; DL.assets.android.size = mb(apk) || DL.assets.android.size; }
      renderDl(curDl);
      if (rel.published_at) {
        const dt = new Date(rel.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
        const meta = document.getElementById('dl-release-date');
        if (meta) meta.textContent = `${tag} · ${dt} · MIT License`;
      }
    })
    .catch(() => {});
})();
