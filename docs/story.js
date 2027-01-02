/* =====================================================================
 * AI Recorder — Scroll-Story Engine (GSAP + ScrollTrigger)
 * Adaptive Dark/Light Theme + Matching Dark/Light Videos & Screenshots
 * ===================================================================== */
(function () {
  const REPO = 'faithpoovathingal/AI-Recorder';
  const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;

  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5 5l1.6 1.6M17.4 17.4L19 19M19 5l-1.6 1.6M6.6 17.4L5 19"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/></svg>';

  // 1. Theme toggle + AUTO-SWAPPING dark/light screenshots & videos!
  function syncMediaTheme(mode) {
    document.querySelectorAll('img[data-light][data-dark]').forEach((img) => {
      const target = mode === 'dark' ? img.dataset.dark : img.dataset.light;
      if (img.getAttribute('src') !== target) img.setAttribute('src', target);
    });
    document.querySelectorAll('video[data-light][data-dark]').forEach((vid) => {
      const target = mode === 'dark' ? vid.dataset.dark : vid.dataset.light;
      if (vid.getAttribute('src') !== target) {
        const wasPlaying = !vid.paused;
        const t = vid.currentTime || 0;
        vid.setAttribute('src', target);
        vid.load();
        vid.currentTime = t;
        if (wasPlaying || vid.hasAttribute('autoplay')) vid.play().catch(() => {});
      }
    });
  }

  function applyTheme(mode) {
    const next = mode === 'dark' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.innerHTML = next === 'dark' ? SUN : MOON;
      btn.setAttribute('aria-label', next === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    });
    syncMediaTheme(next);
    try { localStorage.setItem('air-site-theme', next); } catch {}
  }

  let initialTheme = 'light';
  try {
    const saved = localStorage.getItem('air-site-theme');
    if (saved === 'dark' || saved === 'light') initialTheme = saved;
    else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) initialTheme = 'dark';
  } catch {}
  applyTheme(initialTheme);
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));
  });

  // 2. Mobile drawer
  const menuBtn = document.getElementById('tb-menu-btn');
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

  // 3. GSAP + ScrollTrigger Story Choreography (tara.com inspired!)
  const hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  if (hasGsap && !reduceMotion && window.innerWidth > 900) {
    root.classList.add('story');
    const gsap = window.gsap;
    const ST = window.ScrollTrigger;
    gsap.registerPlugin(ST);

    // 3a. Hero frame subtle zoom + Pop-Out Button Callouts fan outward on scroll
    if (document.querySelector('.hero-device-frame')) {
      gsap.fromTo('.hero-device-frame', { scale: 0.96, y: 18 }, {
        scale: 1, y: 0, ease: 'none',
        scrollTrigger: { trigger: '.hero-device-wrap', start: 'top 90%', end: 'top 25%', scrub: 0.6 },
      });
      gsap.fromTo('.pop-rec', { x: 10, opacity: 1 }, { x: -16, y: -10, opacity: 1, scrollTrigger: { trigger: '.hero-device-wrap', start: 'top 80%', end: 'center 40%', scrub: 0.5 } });
      gsap.fromTo('.pop-rw', { y: 8, opacity: 1 }, { y: -14, opacity: 1, scrollTrigger: { trigger: '.hero-device-wrap', start: 'top 80%', end: 'center 40%', scrub: 0.5 } });
      gsap.fromTo('.pop-ml', { y: 8, opacity: 1 }, { y: -14, opacity: 1, scrollTrigger: { trigger: '.hero-device-wrap', start: 'top 78%', end: 'center 38%', scrub: 0.5 } });
      gsap.fromTo('.pop-bk', { x: -10, opacity: 1 }, { x: 16, y: 8, opacity: 1, scrollTrigger: { trigger: '.hero-device-wrap', start: 'top 75%', end: 'center 35%', scrub: 0.5 } });
    }

    // 3b. Word-by-word Thesis Scrub (tara.com Phase B!)
    const thesis = document.getElementById('thesis-text');
    if (thesis) {
      const words = thesis.textContent.trim().split(/\s+/);
      thesis.textContent = '';
      words.forEach((w, idx) => {
        const span = document.createElement('span');
        span.className = 'thesis-word';
        span.textContent = w;
        thesis.appendChild(span);
        if (idx < words.length - 1) thesis.appendChild(document.createTextNode(' '));
      });
      const wordEls = thesis.querySelectorAll('.thesis-word');
      gsap.to(wordEls, {
        opacity: 1, stagger: 0.08, ease: 'none',
        scrollTrigger: { trigger: '.thesis-section', start: 'top 75%', end: 'bottom 45%', scrub: 0.5 },
      });
    }

    // 3c. Chapter 1: RECORD [●] EVERYTHING — Circle-to-Fullscreen Flood + Record Button Scales Into Full Video Frame!
    const portal = document.getElementById('record-portal');
    if (portal) {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: portal,
          start: 'top top',
          end: '+=320%',
          pin: true,
          scrub: 0.7,
        },
      });
      tl.fromTo('.pl-top', { x: '35%' }, { x: '0%', ease: 'none', duration: 1 }, 0)
        .fromTo('.pl-bot', { x: '-35%' }, { x: '0%', ease: 'none', duration: 1 }, 0)
        .to('.portal-flood', { clipPath: 'circle(150% at 50% 50%)', ease: 'power2.inOut', duration: 1.2 }, 0.7)
        .to('.portal-marquee-wrap', { opacity: 0, duration: 0.5 }, 1.1)
        // Record button pops in, scales UP, and morphs into the real live video frame!
        .fromTo('.record-morph-btn', { scale: 0.7, opacity: 0 }, { scale: 1.18, opacity: 1, duration: 0.6 }, 1.4)
        .to('.record-morph-btn', { scale: 2.2, opacity: 0, duration: 0.7 }, 2.05)
        .fromTo('.portal-video-frame', { scale: 0.36, opacity: 0, y: 24 }, { scale: 1, opacity: 1, y: 0, duration: 0.9, ease: 'power2.out' }, 2.0)
        // Beats 1 → 2 → 3 crossfade smoothly beside the playing video
        .to('#rec-beat-1', { opacity: 0, y: -18, duration: 0.45 }, 3.1)
        .fromTo('#rec-beat-2', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.55 }, 3.35)
        .to('#rec-beat-2', { opacity: 0, y: -18, duration: 0.45 }, 4.2)
        .fromTo('#rec-beat-3', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.55 }, 4.45)
        .to({}, { duration: 0.6 });
    }

    // 3d. Chapter 2: AI REWRITE — Real Gradient Shimmer Video + Pop-out Badge + 3 Beats
    const rwSec = document.getElementById('rewrite-story');
    if (rwSec) {
      const rwTl = gsap.timeline({
        scrollTrigger: {
          trigger: rwSec,
          start: 'top top',
          end: '+=240%',
          pin: true,
          scrub: 0.7,
        },
      });
      rwTl.fromTo('.rw-video-wrap', { scale: 0.92, y: 30 }, { scale: 1, y: 0, duration: 0.8 }, 0)
        .fromTo('.rw-pop-badge', { scale: 0.7, y: -12, opacity: 0 }, { scale: 1, y: 0, opacity: 1, duration: 0.5 }, 0.3)
        .to('#rw-beat-1', { opacity: 0, y: -18, duration: 0.4 }, 1.2)
        .fromTo('#rw-beat-2', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5 }, 1.4)
        .to('#rw-beat-2', { opacity: 0, y: -18, duration: 0.4 }, 2.2)
        .fromTo('#rw-beat-3', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5 }, 2.4)
        .to({}, { duration: 0.5 });
    }

    // 3e. Scrubbing 20-script horizontal strip inside #why
    const scriptTrack = document.querySelector('.why-marquee-track');
    if (scriptTrack) {
      gsap.fromTo(scriptTrack, { x: 0 }, {
        x: () => -(scriptTrack.scrollWidth - scriptTrack.parentElement.clientWidth + 32),
        ease: 'none',
        scrollTrigger: { trigger: '.why-marquee-box', start: 'top 85%', end: 'bottom 15%', scrub: 0.6 },
      });
    }

    // 3f. Chapter 5: Pinned Horizontal Deck ("Under the hood")
    const howPin = document.getElementById('how-pin');
    const howTrack = document.getElementById('how-track');
    if (howPin && howTrack) {
      gsap.to(howTrack, {
        x: () => -(howTrack.scrollWidth - window.innerWidth + 48),
        ease: 'none',
        scrollTrigger: {
          trigger: howPin,
          start: 'top top',
          end: () => `+=${Math.max(800, howTrack.scrollWidth - window.innerWidth + 240)}`,
          pin: true,
          scrub: 0.7,
          invalidateOnRefresh: true,
        },
      });
    }
  }

  // 4. Interactive 11-Language Switcher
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
  document.querySelectorAll('.lang-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const d = PH_DATA[chip.dataset.lang]; if (!d) return;
      document.querySelectorAll('.lang-chip').forEach((c) => c.classList.toggle('active', c === chip));
      const lin = document.getElementById('lang-latin');
      const nat = document.getElementById('lang-native');
      const lbl = document.getElementById('lang-kb-lbl');
      if (lin) lin.textContent = d.latin;
      if (nat) nat.textContent = d.native;
      if (lbl) lbl.textContent = `${d.kb}: ON · ${d.note}`;
    });
  });

  // 5. Unified Download toggle
  const DL = {
    ver: 'v1.2.0',
    assets: {
      mac:     { title: 'macOS', size: '234 MB · Universal DMG', note: 'Apple Silicon and Intel. Right-click → Open once on first launch; future updates apply silently.', cta: 'Download .dmg', url: 'https://github.com/faithpoovathingal/AI-Recorder/releases/download/v1.2.0/AIRecorderCompanion-1.2.0-mac.dmg', alt: 'Download .pkg installer', altUrl: 'https://github.com/faithpoovathingal/AI-Recorder/releases/download/v1.2.0/AIRecorderCompanion-1.2.0-mac.pkg' },
      windows: { title: 'Windows', size: '184 MB · x64 Setup', note: 'NSIS installer with Start Menu & Desktop shortcuts and silent background updates.', cta: 'Download .exe', url: 'https://github.com/faithpoovathingal/AI-Recorder/releases/download/v1.2.0/AIRecorderCompanion-Setup-1.2.0.exe', alt: 'All releases on GitHub', altUrl: 'https://github.com/faithpoovathingal/AI-Recorder/releases' },
      android: { title: 'Android', size: '52 MB · APK', note: 'Direct APK install with foreground recorder, Scan & OCR, Share-to-Import, and TinyASR offline mode.', cta: 'Download .apk', url: 'https://github.com/faithpoovathingal/AI-Recorder/releases/download/v1.2.0/AIRecorder-1.2.0.apk', alt: 'Read changelog', altUrl: 'changelog/' },
      web:     { title: 'Web App', size: 'Zero install · PWA', note: 'Works in Safari, Chrome, Edge, and Brave on iPhone & Desktop. Keys stay in browser localStorage.', cta: 'Launch Web App', url: 'app/', alt: 'Read feature guide', altUrl: 'blog/' },
    },
  };
  let curDl = /Win/i.test(navigator.platform) ? 'windows' : /Android/i.test(navigator.userAgent) ? 'android' : 'mac';
  function renderDl(k) {
    curDl = k;
    const d = DL.assets[k];
    const titleEl = document.getElementById('dl-platform-title');
    if (!d || !titleEl) return;
    document.querySelectorAll('.dl-tab').forEach((b) => b.classList.toggle('active', b.dataset.dl === k));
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
  document.querySelectorAll('.dl-tab').forEach((b) => b.addEventListener('click', () => renderDl(b.dataset.dl)));
  renderDl(curDl);

  // 6. Lightbox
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

  // 7. Hydrate live GitHub release metadata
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
      if (dmg) { DL.assets.mac.url = dmg.browser_download_url; DL.assets.mac.size = `${mb(dmg)} · Universal DMG`; }
      if (pkg) DL.assets.mac.altUrl = pkg.browser_download_url;
      if (exe) { DL.assets.windows.url = exe.browser_download_url; DL.assets.windows.size = `${mb(exe)} · x64 Setup`; }
      if (apk) { DL.assets.android.url = apk.browser_download_url; DL.assets.android.size = `${mb(apk)} · APK`; }
      renderDl(curDl);
      if (rel.published_at) {
        const dt = new Date(rel.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
        const meta = document.getElementById('dl-release-date');
        if (meta) meta.textContent = `${tag} · ${dt} · MIT License`;
      }
    })
    .catch(() => {});
})();
