/* AI Recorder — GitHub Pages Website Script */
(function () {
  const REPO = 'faithpoovathingal/AI-Recorder';
  const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`;

  const PURPLE_THEME = {
    dark: ['#B69DFF', '#8B5CF6', '#2C214A', 'rgba(182, 157, 255, 0.16)'],
    light: ['#6D3FD1', '#5B21B6', '#EDE9FE', 'rgba(109, 63, 209, 0.12)'],
  };

  const SUN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5 5l1.6 1.6M17.4 17.4L19 19M19 5l-1.6 1.6M6.6 17.4L5 19"/></svg>';
  const MOON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/></svg>';

  const root = document.documentElement;
  const themeBtn = document.getElementById('theme-toggle');

  function applyTheme(mode) {
    const next = mode === 'light' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    if (themeBtn) themeBtn.innerHTML = next === 'dark' ? SUN_SVG : MOON_SVG;
    try { localStorage.setItem('air-site-theme', next); } catch {}
  }

  let initialTheme = 'dark';
  try { initialTheme = localStorage.getItem('air-site-theme') || 'dark'; } catch {}
  applyTheme(initialTheme);

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }

  // Interactive 20-language phonetic typing preview
  const LANG_SAMPLES = {
    hi: { meta: 'Hindi · India · Hinglish', latin: 'namaste', native: 'नमस्ते' },
    ml: { meta: 'Malayalam · India · Manglish', latin: 'namaskaram', native: 'നമസ്കാരം' },
    ta: { meta: 'Tamil · India · Tanglish', latin: 'vanakkam', native: 'வணக்கம்' },
    te: { meta: 'Telugu · India · Tenglish', latin: 'namaskaram', native: 'నమస్కారం' },
    kn: { meta: 'Kannada · India · Kanglish', latin: 'namaskara', native: 'ನಮಸ್ಕಾರ' },
    bn: { meta: 'Bengali · India · Banglish', latin: 'nomoshkar', native: 'নমস্কার' },
    gu: { meta: 'Gujarati · India · Gujlish', latin: 'namaste', native: 'નમસ્તે' },
    zh: { meta: 'Chinese · China · Pinyin', latin: 'nihao', native: '你好' },
    ja: { meta: 'Japanese · Japan · Romaji', latin: 'konnichiwa', native: 'こんにちは' },
    ar: { meta: 'Arabic · Middle East · Arabizi', latin: 'marhaba', native: 'مرحبا' },
    ru: { meta: 'Russian · Russia · Translit', latin: 'privet', native: 'Привет' },
  };
  const langSwitcher = document.getElementById('lang-switcher');
  if (langSwitcher) {
    const lpMeta = document.getElementById('lp-meta');
    const lpLatin = document.getElementById('lp-latin');
    const lpNative = document.getElementById('lp-native');
    langSwitcher.querySelectorAll('button.lang-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sample = LANG_SAMPLES[btn.dataset.lang];
        if (!sample) return;
        langSwitcher.querySelectorAll('button.lang-pill').forEach((b) => {
          b.classList.toggle('active', b === btn);
          b.setAttribute('aria-selected', String(b === btn));
        });
        if (lpMeta) lpMeta.textContent = sample.meta;
        if (lpLatin) lpLatin.textContent = sample.latin;
        if (lpNative) lpNative.textContent = sample.native;
      });
    });
  }

  // Mobile navigation
  const mobileBtn = document.getElementById('mobile-menu-btn');
  const mobileNav = document.getElementById('mobile-nav');
  if (mobileBtn && mobileNav) {
    mobileBtn.addEventListener('click', () => {
      const open = mobileNav.hasAttribute('hidden');
      if (open) mobileNav.removeAttribute('hidden');
      else mobileNav.setAttribute('hidden', '');
      mobileBtn.setAttribute('aria-expanded', String(open));
    });
    mobileNav.querySelectorAll('a').forEach(a => {
      a.addEventListener('click', () => {
        mobileNav.setAttribute('hidden', '');
        mobileBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Platform showcase tabs
  document.querySelectorAll('.platform-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.platform;
      document.querySelectorAll('.platform-tab').forEach(t => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('.platform-panel').forEach(panel => {
        const match = panel.id === `panel-${target}`;
        panel.classList.toggle('active', match);
        if (match) panel.removeAttribute('hidden');
        else panel.setAttribute('hidden', '');
      });
    });
  });

  // Lightbox
  const lightbox = document.getElementById('lightbox');
  const lbImg = document.getElementById('lightbox-img');
  const lbCap = document.getElementById('lightbox-caption');
  const lbClose = document.getElementById('lightbox-close');

  function closeLightbox() {
    lightbox.setAttribute('hidden', '');
    lbImg.src = '';
  }

  document.querySelectorAll('.zoomable').forEach(img => {
    img.addEventListener('click', () => {
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt || '';
      lbCap.textContent = img.alt || '';
      lightbox.removeAttribute('hidden');
    });
  });
  lbClose?.addEventListener('click', closeLightbox);
  lightbox?.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lightbox && !lightbox.hasAttribute('hidden')) closeLightbox();
  });

  // Live GitHub Release metadata
  function fmtSize(bytes) {
    if (!bytes || isNaN(bytes)) return '';
    return `· ${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  }

  function cleanNotes(md) {
    return String(md || '')
      .replace(/\r\n/g, '\n')
      .replace(/^#{1,4}\s*/gm, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .trim() || 'Visit GitHub Releases for full details.';
  }

  fetch(RELEASE_API)
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then(rel => {
      const tag = rel.tag_name || 'v1.1.6';
      ['nav-version', 'hero-dl-version', 'dl-version'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = tag;
      });
      if (rel.published_at) {
        const dt = new Date(rel.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
        const meta = document.getElementById('dl-meta');
        if (meta) meta.textContent = `Released ${dt} · Public builds contain zero bundled API keys or personal data.`;
      }

      const assets = Array.isArray(rel.assets) ? rel.assets : [];
      const findAsset = (re) => assets.find(a => re.test(a.name || ''));

      const apk = findAsset(/\.apk$/i);
      if (apk) {
        document.getElementById('dl-android').href = apk.browser_download_url;
        document.getElementById('dl-android-size').textContent = fmtSize(apk.size);
      }
      const exe = findAsset(/\.exe$/i);
      if (exe) {
        document.getElementById('dl-windows').href = exe.browser_download_url;
        document.getElementById('dl-windows-size').textContent = fmtSize(exe.size);
      }
      const dmg = findAsset(/\.dmg$/i);
      if (dmg) {
        document.getElementById('dl-mac-dmg').href = dmg.browser_download_url;
        document.getElementById('dl-mac-dmg-size').textContent = fmtSize(dmg.size);
      }
      const pkg = findAsset(/\.pkg$/i);
      if (pkg) {
        document.getElementById('dl-mac-pkg').href = pkg.browser_download_url;
        document.getElementById('dl-mac-pkg-size').textContent = fmtSize(pkg.size);
      }

      const rnTitle = document.getElementById('rn-title');
      const rnBody = document.getElementById('rn-body');
      if (rnTitle) rnTitle.textContent = `${tag} Release Notes`;
      if (rnBody) rnBody.textContent = cleanNotes(rel.body);
    })
    .catch(() => {
      const rnBody = document.getElementById('rn-body');
      if (rnBody) rnBody.textContent = 'Click "All releases →" to view full release notes and installers on GitHub.';
    });
})();
