const { app, BrowserWindow, ipcMain, dialog, shell, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const ICON_PATH = path.join(__dirname, 'build', 'icon.ico');
const ICON_PNG = path.join(__dirname, 'build', 'icon.png');
const APP_ICON = process.platform === 'darwin' ? ICON_PNG : ICON_PATH;
const AutoLaunch = require('electron-auto-launch');
const { Bonjour } = require('bonjour-service');
const { execFile, spawn } = require('child_process');
const crypto = require('crypto');
const https = require('https');
const http = require('http');

const bonjour = new Bonjour();

const SYNC_PORT = 8971;
function getSyncConfig() {
  const s = loadSettings();
  return {
    serverUrl: String(s.syncServerUrl || process.env.AIR_SYNC_URL || '').trim().replace(/\/+$/, ''),
    apiKey: String(s.syncApiKey || process.env.AIR_SYNC_KEY || '').trim(),
  };
}

const DOCS_DIR = path.join(os.homedir(), 'Documents', 'AI Recorder');
const AUDIO_DIR = path.join(DOCS_DIR, 'Recordings');
const TRANSCRIPT_DIR = path.join(DOCS_DIR, 'Transcripts');
const INBOX_DIR = path.join(DOCS_DIR, 'From Phone');
const BOOK_ASSETS_DIR = path.join(DOCS_DIR, 'BookAssets');

fs.mkdirSync(AUDIO_DIR, { recursive: true });
fs.mkdirSync(TRANSCRIPT_DIR, { recursive: true });
fs.mkdirSync(INBOX_DIR, { recursive: true });
fs.mkdirSync(BOOK_ASSETS_DIR, { recursive: true });

let mainWindow = null;
let dualWindow = null;
let dualEnabled = false;
let dualSwapped = false;
let dualLastFile = null;
let dualLastType = null; // 'txt' | 'audio'
let lastDisplaySignature = '';
let dualRepositioning = false;
let syncServer = null;
let tray = null;
let quitting = false;

// Auto-start with Windows boot
const autoLauncher = new AutoLaunch({
  name: 'AI Recorder Companion',
  path: process.execPath,
});

function createWindow() {
  const { screen } = require('electron');
  const wa = screen.getPrimaryDisplay().workAreaSize;
  const winW = Math.min(1260, Math.max(980, wa.width - 32));
  const winH = Math.min(820, Math.max(680, wa.height - 32));
  mainWindow = new BrowserWindow({
    width: winW,
    height: winH,
    minWidth: 940,
    minHeight: 640,
    backgroundColor: '#070708',
    title: 'AI Recorder Companion',
    icon: APP_ICON,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.removeMenu();
  mainWindow.loadFile(path.join(__dirname, 'app', 'index.html'));

  // Closing the window hides to tray instead of quitting (keeps cloud sync alive)
  mainWindow.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      mainWindow.hide();
      if (dualWindow && !dualWindow.isDestroyed()) dualWindow.hide();
    }
  });
}

// ---------- Premiere Pro-style Dual-Monitor Workspace ----------
function getSortedDisplays() {
  const { screen } = require('electron');
  return [...screen.getAllDisplays()].sort(
    (a, b) => (b.workArea.width * b.workArea.height) - (a.workArea.width * a.workArea.height)
  );
}

function getDualStatus() {
  const sorted = getSortedDisplays();
  const big = sorted[0] || null;
  const small = sorted[1] || null;
  const editorDisp = dualEnabled && sorted.length >= 2 ? (dualSwapped ? small : big) : big;
  const libraryDisp = dualEnabled && sorted.length >= 2 ? (dualSwapped ? big : small) : big;
  return {
    active: Boolean(dualEnabled && dualWindow && !dualWindow.isDestroyed()),
    displayCount: sorted.length,
    swapped: dualSwapped,
    autoDual: loadSettings().autoDualMonitor !== false,
    displays: sorted.map((d, idx) => {
      let role = 'Primary';
      if (sorted.length >= 2) {
        if (editorDisp && d.id === editorDisp.id) role = 'Editor (Big)';
        else if (libraryDisp && d.id === libraryDisp.id) role = 'Library';
      }
      return {
        id: d.id,
        label: d.label || `Display ${idx + 1}`,
        width: d.workArea.width,
        height: d.workArea.height,
        isBiggest: idx === 0,
        role,
      };
    }),
  };
}

function broadcastDualStatus() {
  const status = getDualStatus();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('dual-status', status);
  }
  if (dualWindow && !dualWindow.isDestroyed()) {
    dualWindow.webContents.send('dual-status', status);
  }
}

function fitWindowToWorkArea(win, workArea) {
  if (!win || win.isDestroyed() || !workArea) return;
  try {
    if (win.isMaximized()) win.unmaximize();
    win.setBounds({
      x: Math.round(workArea.x),
      y: Math.round(workArea.y),
      width: Math.round(workArea.width),
      height: Math.round(workArea.height),
    });
  } catch {}
}

function getDisplaySignature(displays) {
  return (displays || [])
    .map(d => `${d.id}:${d.bounds.x},${d.bounds.y},${d.bounds.width}x${d.bounds.height}`)
    .sort()
    .join('|');
}

function exitWindowFullscreen(win) {
  if (!win || win.isDestroyed()) return;
  try {
    if (process.platform === 'darwin' && typeof win.isSimpleFullScreen === 'function' && win.isSimpleFullScreen()) {
      win.setSimpleFullScreen(false);
    }
    if (win.isFullScreen()) win.setFullScreen(false);
    if (win.isMaximized()) win.unmaximize();
  } catch {}
}

function placeCleanOutputOnDisplay(win, display) {
  if (!win || win.isDestroyed() || !display?.bounds) return;
  const b = {
    x: Math.round(display.bounds.x),
    y: Math.round(display.bounds.y),
    width: Math.round(display.bounds.width),
    height: Math.round(display.bounds.height),
  };
  try {
    win.setAutoHideMenuBar(true);
    win.setMenuBarVisibility(false);
    const alreadyFull = (process.platform === 'darwin' && typeof win.isSimpleFullScreen === 'function' && win.isSimpleFullScreen())
      || win.isFullScreen();
    if (!alreadyFull) {
      win.setBounds(b);
      if (process.platform === 'darwin') {
        win.setSimpleFullScreen(true);
      } else {
        win.setFullScreen(true);
      }
    }
  } catch {}
}

function positionDualWindows({ forceResetFullscreen = false } = {}) {
  if (dualRepositioning) return;
  if (!dualWindow || dualWindow.isDestroyed() || !mainWindow || mainWindow.isDestroyed()) return;
  dualRepositioning = true;
  try {
    const sorted = getSortedDisplays();
    lastDisplaySignature = getDisplaySignature(sorted);
    if (sorted.length >= 2) {
      const big = sorted[0];
      const small = sorted[1];
      const editorDisp = dualSwapped ? small : big;
      const libraryDisp = dualSwapped ? big : small;
      fitWindowToWorkArea(mainWindow, libraryDisp.workArea);
      if (forceResetFullscreen) exitWindowFullscreen(dualWindow);
      placeCleanOutputOnDisplay(dualWindow, editorDisp);
    } else if (sorted.length === 1) {
      // Preview mode on a single display: tile side-by-side cleanly (windowed)
      exitWindowFullscreen(dualWindow);
      const wa = sorted[0].workArea;
      const leftW = Math.max(360, Math.round(wa.width * 0.31));
      fitWindowToWorkArea(mainWindow, { x: wa.x, y: wa.y, width: leftW, height: wa.height });
      fitWindowToWorkArea(dualWindow, { x: wa.x + leftW, y: wa.y, width: wa.width - leftW, height: wa.height });
    }
  } finally {
    // Cooldown prevents macOS fullscreen/bounds events from re-triggering positioning in a loop
    setTimeout(() => { dualRepositioning = false; }, 900);
  }
}

function createDualEditorWindow() {
  if (dualWindow && !dualWindow.isDestroyed()) {
    dualWindow.show();
    dualWindow.focus();
    return dualWindow;
  }
  const sorted = getSortedDisplays();
  const isRealDual = sorted.length >= 2;
  const targetDisp = isRealDual ? (dualSwapped ? sorted[1] : sorted[0]) : sorted[0];
  const tb = targetDisp?.bounds || { x: 0, y: 0, width: 1100, height: 780 };
  dualWindow = new BrowserWindow({
    x: isRealDual ? Math.round(tb.x) : undefined,
    y: isRealDual ? Math.round(tb.y) : undefined,
    width: isRealDual ? Math.round(tb.width) : 1100,
    height: isRealDual ? Math.round(tb.height) : 780,
    minWidth: 680,
    minHeight: 520,
    frame: !isRealDual,
    autoHideMenuBar: true,
    fullscreenable: true,
    hasShadow: !isRealDual,
    show: false,
    backgroundColor: '#070708',
    title: 'AI Recorder Studio — Editor Display',
    icon: APP_ICON,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  dualWindow.removeMenu();
  dualWindow.loadFile(path.join(__dirname, 'app', 'index.html'), {
    query: { role: 'editor', clean: isRealDual ? '1' : '0' },
  });

  dualWindow.once('ready-to-show', () => {
    if (!dualWindow || dualWindow.isDestroyed()) return;
    dualWindow.show();
    positionDualWindows({ forceResetFullscreen: false });
  });

  dualWindow.webContents.once('did-finish-load', () => {
    broadcastDualStatus();
    if (dualLastFile && dualWindow && !dualWindow.isDestroyed()) {
      dualWindow.webContents.send('dual-message', {
        type: dualLastType === 'audio' ? 'open-audio' : 'open-file',
        file: dualLastFile,
      });
    }
  });

  dualWindow.on('closed', () => {
    const wasActive = dualEnabled;
    dualWindow = null;
    dualEnabled = false;
    if (wasActive && !quitting && mainWindow && !mainWindow.isDestroyed()) {
      broadcastDualStatus();
      if (dualLastFile) {
        mainWindow.webContents.send('dual-message', {
          type: 'restore-active',
          file: dualLastFile,
          fileType: dualLastType,
        });
      }
      mainWindow.show();
      mainWindow.focus();
    }
  });
  return dualWindow;
}

function enableDualMode({ force = false } = {}) {
  const sorted = getSortedDisplays();
  if (sorted.length < 2 && !force) {
    return { ok: false, reason: 'single-display', status: getDualStatus() };
  }
  dualEnabled = true;
  lastDisplaySignature = getDisplaySignature(sorted);
  createDualEditorWindow();
  broadcastDualStatus();
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    if (sorted.length >= 2) {
      mainWindow.webContents.send('toast', {
        text: 'Dual Monitor Studio active — Editor moved to bigger screen',
        color: 'green',
      });
    }
  }
  return { ok: true, status: getDualStatus() };
}

function disableDualMode(restoreActive = true) {
  dualEnabled = false;
  dualSwapped = false;
  if (dualWindow && !dualWindow.isDestroyed()) {
    exitWindowFullscreen(dualWindow);
    try { dualWindow.destroy(); } catch {}
  }
  dualWindow = null;
  if (mainWindow && !mainWindow.isDestroyed()) {
    const { screen } = require('electron');
    const wa = screen.getPrimaryDisplay().workArea;
    const winW = Math.min(1280, Math.max(980, wa.width - 40));
    const winH = Math.min(840, Math.max(680, wa.height - 40));
    fitWindowToWorkArea(mainWindow, {
      x: wa.x + Math.round((wa.width - winW) / 2),
      y: wa.y + Math.round((wa.height - winH) / 2),
      width: winW,
      height: winH,
    });
    mainWindow.show();
    mainWindow.focus();
    if (restoreActive && dualLastFile) {
      mainWindow.webContents.send('dual-message', {
        type: 'restore-active',
        file: dualLastFile,
        fileType: dualLastType,
      });
    }
  }
  broadcastDualStatus();
  return { ok: true, status: getDualStatus() };
}

function swapDualMonitors() {
  if (!dualEnabled || getSortedDisplays().length < 2) {
    return { ok: false, status: getDualStatus() };
  }
  dualSwapped = !dualSwapped;
  dualRepositioning = true;
  if (dualWindow && !dualWindow.isDestroyed()) exitWindowFullscreen(dualWindow);
  setTimeout(() => {
    dualRepositioning = false;
    positionDualWindows({ forceResetFullscreen: true });
    broadcastDualStatus();
  }, 220);
  return { ok: true, status: getDualStatus() };
}

function createTray() {
  let icon = nativeImage.createFromPath(APP_ICON);
  if (process.platform === 'darwin' && !icon.isEmpty()) {
    icon = icon.resize({ width: 18, height: 18 });
  }
  tray = new Tray(icon);
  tray.setToolTip('AI Recorder Companion — cloud sync running');
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Open AI Recorder Companion', click: () => {
        if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
        else createWindow();
        if (dualEnabled && dualWindow && !dualWindow.isDestroyed()) dualWindow.show();
      } },
    { label: 'Toggle Dual Monitor Studio', click: () => {
        if (dualEnabled) disableDualMode(true);
        else enableDualMode({ force: false });
      } },
    { label: 'Swap Dual Monitors', click: () => swapDualMonitors() },
    { type: 'separator' },
    { label: 'Cloud sync: active', enabled: false },
    { label: `Version ${app.getVersion()} — Check for updates`, click: () => checkAppUpdatesNow(true) },
    { type: 'separator' },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => {
    if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
  });
}

let autoUpdaterRef = null;
let macUpdateInFlight = false;
const GITHUB_LATEST_DOWNLOAD = 'https://github.com/faithpoovathingal/AI-Recorder/releases/latest/download';

function compareSemver(a, b) {
  const pa = String(a || '0').replace(/^v/i, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '0').replace(/^v/i, '').split('-')[0].split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function httpGetFollow(url, destFile = null, redirectsLeft = 6) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https:') ? https : http;
    const req = client.get(url, { headers: { 'User-Agent': 'AI-Recorder-Companion-Updater' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirectsLeft > 0) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url).toString();
        return resolve(httpGetFollow(nextUrl, destFile, redirectsLeft - 1));
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      if (destFile) {
        const ws = fs.createWriteStream(destFile);
        res.pipe(ws);
        ws.on('finish', () => ws.close(() => resolve(destFile)));
        ws.on('error', (err) => { try { fs.unlinkSync(destFile); } catch {} reject(err); });
      } else {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      }
    });
    req.setTimeout(destFile ? 300000 : 15000, () => req.destroy(new Error('Request timed out')));
    req.on('error', reject);
  });
}

function parseLatestMacYml(yml) {
  const lines = String(yml || '').split(/\r?\n/);
  let version = '';
  let zipUrl = '';
  let zipSha512 = '';
  let topPath = '';
  let topSha512 = '';
  let curUrl = '';
  let curSha512 = '';
  const flushEntry = () => {
    if (curUrl && /\.zip$/i.test(curUrl)) {
      zipUrl = curUrl;
      zipSha512 = curSha512;
    }
    curUrl = '';
    curSha512 = '';
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const vMatch = line.match(/^version:\s*['"]?([^'"]+)['"]?$/);
    if (vMatch) { version = vMatch[1].trim(); continue; }
    const itemUrl = line.match(/^-\s*url:\s*['"]?([^'"]+)['"]?$/);
    if (itemUrl) { flushEntry(); curUrl = itemUrl[1].trim(); continue; }
    const subSha = raw.match(/^\s{4,}sha512:\s*['"]?([^'"]+)['"]?$/);
    if (subSha && curUrl) { curSha512 = subSha[1].trim(); continue; }
    const pMatch = line.match(/^path:\s*['"]?([^'"]+)['"]?$/);
    if (pMatch) { topPath = pMatch[1].trim(); continue; }
    const sMatch = line.match(/^sha512:\s*['"]?([^'"]+)['"]?$/);
    if (sMatch) { topSha512 = sMatch[1].trim(); continue; }
  }
  flushEntry();
  if (!zipUrl && /\.zip$/i.test(topPath)) {
    zipUrl = topPath;
    zipSha512 = topSha512;
  }
  return { version, zipUrl, sha512: zipSha512 };
}

function sha512Base64(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha512');
    const rs = fs.createReadStream(filePath);
    rs.on('data', (d) => hash.update(d));
    rs.on('end', () => resolve(hash.digest('base64')));
    rs.on('error', reject);
  });
}

function execFileAsync(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      resolve(stdout);
    });
  });
}

async function checkMacUpdatesNow(manual = false) {
  if (macUpdateInFlight) {
    return { ok: true, status: 'in-progress', version: app.getVersion() };
  }
  macUpdateInFlight = true;
  const current = app.getVersion();
  try {
    const yml = await httpGetFollow(`${GITHUB_LATEST_DOWNLOAD}/latest-mac.yml`);
    const meta = parseLatestMacYml(yml);
    if (!meta.version || !meta.zipUrl || compareSemver(meta.version, current) <= 0) {
      if (manual) try { mainWindow?.webContents?.send('toast', { text: `Up to date (v${current}) ✓`, color: 'green' }); } catch {}
      return { ok: true, status: 'up-to-date', version: current, latestVersion: meta.version || current };
    }

    try { mainWindow?.webContents?.send('toast', { text: `Downloading update v${meta.version}…`, color: 'accent' }); } catch {}
    const tmpBase = path.join(app.getPath('temp'), `air-mac-update-${Date.now()}`);
    fs.mkdirSync(tmpBase, { recursive: true });
    const zipFile = path.join(tmpBase, path.basename(meta.zipUrl));
    const downloadUrl = meta.zipUrl.startsWith('http')
      ? meta.zipUrl
      : `${GITHUB_LATEST_DOWNLOAD}/${meta.zipUrl.split('/').map(encodeURIComponent).join('/')}`;
    await httpGetFollow(downloadUrl, zipFile);

    if (meta.sha512) {
      const actualSha = await sha512Base64(zipFile);
      if (actualSha !== meta.sha512) {
        try { fs.rmSync(tmpBase, { recursive: true, force: true }); } catch {}
        throw new Error('Update checksum mismatch');
      }
    }

    const extractDir = path.join(tmpBase, 'extracted');
    fs.mkdirSync(extractDir, { recursive: true });
    await execFileAsync('ditto', ['-xk', zipFile, extractDir]);

    const entries = fs.readdirSync(extractDir);
    const appName = entries.find(e => e === 'AI Recorder Companion.app') || entries.find(e => e.endsWith('.app'));
    if (!appName) throw new Error('No .app bundle found in update archive');
    const newAppPath = path.join(extractDir, appName);

    const resolvedBundle = path.resolve(process.execPath, '../../..');
    const targetAppPath = resolvedBundle.endsWith('.app') ? resolvedBundle : '/Applications/AI Recorder Companion.app';

    try { mainWindow?.webContents?.send('toast', { text: `Update v${meta.version} ready — installing automatically…`, color: 'green' }); } catch {}

    const scriptPath = path.join(tmpBase, 'apply-update.sh');
    const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
    const script = [
      '#!/bin/sh',
      `PID=${process.pid}`,
      `NEW_APP=${q(newAppPath)}`,
      `TARGET_APP=${q(targetAppPath)}`,
      `TMP_BASE=${q(tmpBase)}`,
      'i=0',
      'while kill -0 "$PID" 2>/dev/null && [ "$i" -lt 60 ]; do',
      '  sleep 0.25',
      '  i=$((i + 1))',
      'done',
      'BAK_APP="${TARGET_APP}.bak"',
      'SWAP_CMD="rm -rf \\"$BAK_APP\\" && { [ ! -d \\"$TARGET_APP\\" ] || mv \\"$TARGET_APP\\" \\"$BAK_APP\\"; } && mv \\"$NEW_APP\\" \\"$TARGET_APP\\" && { xattr -cr \\"$TARGET_APP\\" 2>/dev/null || true; } && rm -rf \\"$BAK_APP\\""',
      'if [ ! -e "$TARGET_APP" ] || [ -w "$TARGET_APP" ]; then',
      '  if sh -c "$SWAP_CMD"; then',
      '    rm -rf "$TMP_BASE"',
      '    open -a "$TARGET_APP"',
      '  else',
      '    if [ -d "$BAK_APP" ] && [ ! -d "$TARGET_APP" ]; then mv "$BAK_APP" "$TARGET_APP"; fi',
      '    exit 1',
      '  fi',
      'else',
      '  if osascript -e "do shell script \\"$SWAP_CMD\\" with administrator privileges"; then',
      '    rm -rf "$TMP_BASE"',
      '    open -a "$TARGET_APP"',
      '  else',
      '    exit 1',
      '  fi',
      'fi',
      '',
    ].join('\n');
    fs.writeFileSync(scriptPath, script, { mode: 0o755 });

    setTimeout(() => {
      quitting = true;
      const child = spawn('/bin/sh', [scriptPath], { detached: true, stdio: 'ignore' });
      child.unref();
      app.quit();
    }, 3500);

    return { ok: true, status: 'installing', version: current, latestVersion: meta.version };
  } catch (e) {
    if (manual) try { mainWindow?.webContents?.send('toast', { text: `Update check failed: ${e?.message || e}`, color: 'red' }); } catch {}
    return { ok: false, status: 'error', version: current, error: String(e?.message || e) };
  } finally {
    macUpdateInFlight = false;
  }
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;
  if (process.platform === 'darwin') {
    setTimeout(() => { checkMacUpdatesNow(false).catch(() => {}); }, 4500);
    setInterval(() => { checkMacUpdatesNow(false).catch(() => {}); }, 4 * 60 * 60 * 1000);
    return;
  }
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdaterRef = autoUpdater;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowPrerelease = false;

    autoUpdater.on('update-available', (info) => {
      try { mainWindow?.webContents?.send('toast', { text: `Downloading update v${info.version}…`, color: 'accent' }); } catch {}
    });
    autoUpdater.on('update-downloaded', (info) => {
      try { mainWindow?.webContents?.send('toast', { text: `Update v${info.version} ready — installing automatically…`, color: 'green' }); } catch {}
      // Give any active debounced save 3.5s to flush, then silently update & relaunch with zero prompts
      setTimeout(() => {
        quitting = true;
        try { autoUpdater.quitAndInstall(true, true); } catch {}
      }, 3500);
    });
    autoUpdater.on('error', () => {});

    setTimeout(() => { autoUpdater.checkForUpdates().catch(() => {}); }, 4500);
    setInterval(() => { autoUpdater.checkForUpdates().catch(() => {}); }, 4 * 60 * 60 * 1000);
  } catch {}
}

async function checkAppUpdatesNow(manual = false) {
  if (!app.isPackaged) {
    if (manual) try { mainWindow?.webContents?.send('toast', { text: 'Auto-update runs in installed builds', color: 'accent' }); } catch {}
    return { ok: true, status: 'dev', version: app.getVersion() };
  }
  if (process.platform === 'darwin') {
    return await checkMacUpdatesNow(manual);
  }
  if (!autoUpdaterRef) {
    if (manual) try { mainWindow?.webContents?.send('toast', { text: 'Auto-update runs in installed builds', color: 'accent' }); } catch {}
    return { ok: true, status: 'dev', version: app.getVersion() };
  }
  try {
    const res = await autoUpdaterRef.checkForUpdates();
    const latest = res?.updateInfo?.version || app.getVersion();
    if (!res || !res.updateInfo || latest === app.getVersion()) {
      if (manual) try { mainWindow?.webContents?.send('toast', { text: `Up to date (v${app.getVersion()}) ✓`, color: 'green' }); } catch {}
      return { ok: true, status: 'up-to-date', version: app.getVersion(), latestVersion: latest };
    }
    return { ok: true, status: 'available', version: app.getVersion(), latestVersion: latest };
  } catch (e) {
    return { ok: false, status: 'error', version: app.getVersion(), error: String(e?.message || e) };
  }
}

app.whenReady().then(() => {
  // Register auto-start (silently ignore if already registered)
  autoLauncher.isEnabled().then(enabled => {
    if (!enabled) return autoLauncher.enable();
  }).catch(() => {});

  createWindow();
  createTray();
  startSyncServer();
  setupAutoUpdater();

  // Live monitor hot-plug detection (auto-extends like Premiere Pro when a 2nd monitor is connected)
  const { screen } = require('electron');
  screen.on('display-added', () => {
    setTimeout(() => {
      const sorted = getSortedDisplays();
      if (sorted.length >= 2 && loadSettings().autoDualMonitor !== false && !dualEnabled) {
        enableDualMode({ force: false });
      } else {
        broadcastDualStatus();
      }
    }, 600);
  });
  screen.on('display-removed', () => {
    setTimeout(() => {
      const sorted = getSortedDisplays();
      if (dualEnabled && sorted.length < 2) {
        disableDualMode(true);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('toast', {
            text: 'Second monitor disconnected — returned to single window',
            color: 'green',
          });
        }
      } else {
        broadcastDualStatus();
      }
    }, 400);
  });
  let metricsDebounce = null;
  screen.on('display-metrics-changed', () => {
    if (dualRepositioning) return;
    const sig = getDisplaySignature(getSortedDisplays());
    if (sig === lastDisplaySignature) return; // Ignore workArea-only changes (menu bar/dock auto-hide)
    clearTimeout(metricsDebounce);
    metricsDebounce = setTimeout(() => {
      if (dualRepositioning) return;
      const sigNow = getDisplaySignature(getSortedDisplays());
      if (sigNow === lastDisplaySignature) return;
      lastDisplaySignature = sigNow;
      if (dualEnabled) positionDualWindows({ forceResetFullscreen: true });
      broadcastDualStatus();
    }, 350);
  });

  // Auto-activate Dual Monitor Studio on startup if 2+ displays are already attached
  if (getSortedDisplays().length >= 2 && loadSettings().autoDualMonitor !== false) {
    setTimeout(() => enableDualMode({ force: false }), 700);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else {
      mainWindow.show();
      if (dualEnabled && dualWindow && !dualWindow.isDestroyed()) dualWindow.show();
    }
  });
});

// Quit fully only via tray Quit (keeps sync alive when window is closed)
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', (e) => {
  // Do nothing: keep running in tray
});

// ---------- Cloud helpers ----------
function cloudRequest(pathname, options = {}) {
  return new Promise((resolve, reject) => {
    const { serverUrl, apiKey } = getSyncConfig();
    if (!serverUrl || !apiKey) {
      return reject(new Error('Cloud sync not configured in Settings'));
    }
    const url = `${serverUrl}${pathname}`;
    const mod = url.startsWith('https') ? require('https') : require('http');
    const extraHeaders = { ...(options.headers || {}) };
    if (options.body && !extraHeaders['Content-Length']) {
      extraHeaders['Content-Length'] = Buffer.byteLength(options.body);
    }
    const req = mod.request(url, {
      method: options.method || 'GET',
      headers: {
        'X-API-Key': apiKey,
        'X-Device-Id': 'companion-pc',
        ...extraHeaders,
      },
      timeout: options.timeoutMs || 20000,
    }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ status: res.statusCode, headers: res.headers, body: buf });
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${buf.toString('utf-8').slice(0, 200)}`));
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    if (options.body) req.write(options.body);
    req.end();
  });
}

// Poll cloud every 15s: pull new/updated recordings + transcripts into canonical local folders
let lastSyncMs = 0; // start at 0 on boot so no file is ever missed; unchanged files are skipped by mtime
let pollTimer = null;

// Migrate any legacy files from INBOX_DIR ('From Phone') into TRANSCRIPT_DIR so there is only ONE copy
function consolidateInbox() {
  try {
    if (!fs.existsSync(INBOX_DIR)) return;
    for (const name of fs.readdirSync(INBOX_DIR)) {
      const src = path.join(INBOX_DIR, name);
      if (!fs.statSync(src).isFile()) continue;
      const dest = path.join(TRANSCRIPT_DIR, name);
      if (!fs.existsSync(dest) || fs.statSync(src).mtimeMs > fs.statSync(dest).mtimeMs) {
        fs.copyFileSync(src, dest);
        try { fs.utimesSync(dest, new Date(), fs.statSync(src).mtime); } catch {}
      }
      try { fs.unlinkSync(src); } catch {}
    }
  } catch {}
}
consolidateInbox();

// Tombstones: cloud files the user deleted locally — never re-download them.
const TOMBSTONE_PATH = path.join(DOCS_DIR, '.deleted_tombstones.json');
function loadTombstones() {
  try { return new Set(JSON.parse(fs.readFileSync(TOMBSTONE_PATH, 'utf-8'))); }
  catch { return new Set(); }
}
function saveTombstones(set) {
  try { fs.writeFileSync(TOMBSTONE_PATH, JSON.stringify([...set])); } catch {}
}
function tombstone(title, kind) {
  const t = loadTombstones();
  t.add(`${title}|${kind}`);
  saveTombstones(t);
}
function isTombstoned(title, kind) {
  return loadTombstones().has(`${title}|${kind}`);
}

async function pollCloud() {
  try {
    const isFullSync = lastSyncMs === 0;
    const res = await cloudRequest(`/list?since=${lastSyncMs}`);
    const data = JSON.parse(res.body.toString('utf-8'));
    let newCount = 0;
    for (const f of (data.files || [])) {
      try {
        const safeTitle = f.title.replace(/[\/\\:*?"<>|\u200B]/g, '_');
        const kind = f.kind;
        const targetDir = kind === 'txt' || kind === 'docx' || kind === 'pdf' ? TRANSCRIPT_DIR : AUDIO_DIR;
        const target = path.join(targetDir, `${safeTitle}.${kind}`);

        // Skip tombstoned (user-deleted) files — don't resurrect them
        if (isTombstoned(f.title, kind)) continue;

        // Skip if we already have it with the same mtime (no change)
        if (fs.existsSync(target)) {
          const st = fs.statSync(target);
          if (Math.abs(st.mtimeMs - f.updated_at) < 2000) continue;
          // Local file is NEWER than cloud → keep local, push it up instead
          if (st.mtimeMs > f.updated_at) {
            const kindParam = kind === 'txt' || kind === 'docx' || kind === 'pdf' ? kind : 'audio';
            await pushLocalFileToCloud(target, f.title, kindParam, 'pc');
            continue;
          }
        }

        // Download the content (3-minute timeout for large audio files)
        const fileRes = await cloudRequest(`/file?id=${f.id}`, { timeoutMs: 180000 });
        fs.writeFileSync(target, fileRes.body);
        // Set mtime to match cloud
        try { fs.utimesSync(target, new Date(), new Date(f.updated_at)); } catch {}
        newCount++;
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('cloud-file-synced', { title: safeTitle, kind, path: target });
        }
      } catch (fileErr) {
        console.error('pollCloud file error:', f.title, fileErr.message);
      }
    }

    if (isFullSync) {
      // Push any local audio files in AUDIO_DIR not yet on Oracle Cloud
      const cloudAudioKeys = new Set(
        (data.files || [])
          .filter(f => f.kind && f.kind !== 'txt' && f.kind !== 'docx' && f.kind !== 'pdf')
          .map(f => `${f.title.replace(/[\/\\:*?"<>|\u200B]/g, '_').toLowerCase()}|${f.kind.toLowerCase()}`)
      );
      const audioExts = new Set(['.mp3', '.m4a', '.wav', '.ogg', '.aac', '.flac', '.webm', '.opus']);
      try {
        for (const name of fs.readdirSync(AUDIO_DIR)) {
          const ext = path.extname(name).toLowerCase();
          if (!audioExts.has(ext)) continue;
          const base = path.basename(name, ext);
          const kind = ext.slice(1);
          if (isTombstoned(base, kind)) continue;
          if (!cloudAudioKeys.has(`${base.toLowerCase()}|${kind}`)) {
            const full = path.join(AUDIO_DIR, name);
            if (fs.statSync(full).isFile()) {
              await pushLocalFileToCloud(full, base, kind, 'pc');
              newCount++;
            }
          }
        }
      } catch (upErr) {
        console.error('pollCloud audio upload scan error:', upErr.message);
      }
    }

    lastSyncMs = data.server_time || Date.now();
    if (newCount > 0 && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('toast', `☁ ${newCount} file(s) synced`);
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('cloud-status', { ok: true, lastSync: Date.now(), count: newCount });
    }
  } catch (err) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('cloud-status', { ok: false, error: String(err.message || err) });
    }
  }
}

function startPolling() {
  pollCloud();
  pollTimer = setInterval(pollCloud, 15000);
}

// ---------- Local Wi-Fi sync server (phone on same network sends instantly) ----------
function startSyncServer() {
  syncServer = require('http').createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === 'GET' && url.pathname === '/ping') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, name: os.hostname(), port: SYNC_PORT, app: 'AI Recorder Companion' }));
    }

    if (req.method === 'POST' && url.pathname === '/upload') {
      const rawName = url.searchParams.get('name') || `file_${Date.now()}.txt`;
      const kind = url.searchParams.get('kind') || (rawName.endsWith('.mp3') || rawName.endsWith('.m4a') || rawName.endsWith('.wav') ? 'audio' : 'txt');
      const safe = path.basename(rawName).replace(/[/\\:*?"<>|\u200B]/g, '_');
      const targetDir = kind === 'audio' ? AUDIO_DIR : TRANSCRIPT_DIR;
      const dest = path.join(targetDir, safe);
      const ws = fs.createWriteStream(dest);
      req.pipe(ws);
      ws.on('finish', () => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, saved: safe }));
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('inbox-updated');
          mainWindow.webContents.send('toast', `📱 Synced: ${safe}`);
        }
        // Push to Oracle cloud so phone + PC always have the exact same copy
        const title = safe.replace(/\.[^.]+$/, '');
        const uploadKind = kind === 'audio' ? safe.split('.').pop() : 'txt';
        pushLocalFileToCloud(dest, title, uploadKind, 'phone');
      });
      ws.on('error', () => { res.writeHead(500); res.end(); });
      return;
    }

    res.writeHead(404); res.end();
  });

  syncServer.listen(SYNC_PORT, '0.0.0.0', () => {
    try {
      bonjour.publish({ name: `AI Recorder Companion (${os.hostname()})`, type: 'aircompanion', port: SYNC_PORT });
    } catch (e) { console.error('bonjour:', e.message); }
    startPolling();
  });
  syncServer.on('error', (e) => {
    if (mainWindow) mainWindow.webContents.send('sync-error', e.code);
  });
}

async function pushLocalFileToCloud(filePath, title, kind, origin) {
  try {
    const content = fs.readFileSync(filePath);
    await cloudRequest(`/upload?title=${encodeURIComponent(title)}&kind=${kind}&origin=${origin}`, {
      method: 'POST', body: content,
      timeoutMs: 180000,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  } catch (e) { console.error('cloud push failed:', e.message); }
}

// ---------- IPC ----------
ipcMain.handle('dirs', () => ({ docs: DOCS_DIR, audio: AUDIO_DIR, transcripts: TRANSCRIPT_DIR, inbox: INBOX_DIR }));

ipcMain.handle('list-local', async () => {
  consolidateInbox();
  const out = [];
  const seen = new Set();
  const scan = (dir, type) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (!e.isFile()) continue;
      const full = path.join(dir, e.name);
      const key = full.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const st = fs.statSync(full);
      out.push({ name: e.name, path: full, dir, type, size: st.size, mtime: st.mtimeMs });
    }
  };
  scan(AUDIO_DIR, 'audio');
  scan(TRANSCRIPT_DIR, 'transcript');
  out.sort((a, b) => b.mtime - a.mtime);
  return out;
});

ipcMain.handle('read-text', async (_e, p) => {
  if (!isAllowedAppPath(p)) return { ok: false, error: 'Access denied' };
  try { return { ok: true, text: fs.readFileSync(p, 'utf-8') }; }
  catch (err) { return { ok: false, error: String(err) }; }
});

ipcMain.handle('write-text', async (_e, p, text) => {
  if (!isAllowedAppPath(p)) return { ok: false, error: 'Access denied' };
  try {
    let changed = false;
    if (/\.txt$/i.test(p)) {
      const prev = fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : null;
      if (prev !== null && prev !== text) changed = true;
    }
    fs.writeFileSync(p, text, 'utf-8');
    if (changed) {
      try { fs.writeFileSync(`${p}.syncstale`, JSON.stringify({ stale: true, editedAt: Date.now() }), 'utf-8'); } catch {}
    }
    return { ok: true };
  }
  catch (err) { return { ok: false, error: String(err) }; }
});

ipcMain.handle('check-sync-status', async (_e, txtPath) => {
  try {
    if (!txtPath) return { stale: false };
    const stalePath = `${txtPath}.syncstale`;
    if (fs.existsSync(stalePath)) {
      let info = {};
      try { info = JSON.parse(fs.readFileSync(stalePath, 'utf-8')); } catch {}
      return { stale: true, ...info };
    }
    const segPath = txtPath.replace(/\.txt$/i, '_segments.json');
    if (fs.existsSync(txtPath) && fs.existsSync(segPath)) {
      const txtMt = fs.statSync(txtPath).mtimeMs;
      const segMt = fs.statSync(segPath).mtimeMs;
      if (txtMt > segMt + 3000) return { stale: true, editedAt: txtMt };
    }
    return { stale: false };
  } catch {
    return { stale: false };
  }
});

// Settings persistence (API keys, playback speed, preferences)
const SETTINGS_PATH = path.join(DOCS_DIR, '.settings.json');
const PRIVATE_SEED_PATH = path.join(__dirname, 'private-seed.json');

function readJsonSafe(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function loadSettings() {
  const existing = readJsonSafe(SETTINGS_PATH);
  const seed = readJsonSafe(PRIVATE_SEED_PATH);
  if (!existing && seed) {
    saveSettings(seed);
    return seed;
  }
  if (existing && seed) {
    // Only fill in missing/blank fields from seed; never overwrite user-saved keys or settings
    let changed = false;
    const merged = { ...existing };
    for (const key of ['syncServerUrl', 'syncApiKey', 'geminiApiKey']) {
      if (!String(merged[key] || '').trim() && String(seed[key] || '').trim()) {
        merged[key] = seed[key];
        changed = true;
      }
    }
    if ((!Array.isArray(merged.geminiApiKeys) || merged.geminiApiKeys.length === 0) && Array.isArray(seed.geminiApiKeys) && seed.geminiApiKeys.length > 0) {
      merged.geminiApiKeys = seed.geminiApiKeys;
      changed = true;
    }
    if (changed) saveSettings(merged);
    return merged;
  }
  return existing || {};
}
function saveSettings(obj) {
  try { fs.writeFileSync(SETTINGS_PATH, JSON.stringify(obj, null, 2), 'utf-8'); } catch {}
}

function getConfiguredKeys(settings) {
  const keys = [];
  if (Array.isArray(settings?.geminiApiKeys)) {
    for (const k of settings.geminiApiKeys) {
      if (typeof k === 'string' && k.trim()) keys.push(k.trim());
    }
  }
  if (typeof settings?.geminiApiKey === 'string' && settings.geminiApiKey.trim()) {
    keys.push(settings.geminiApiKey.trim());
  }
  return [...new Set(keys)];
}

ipcMain.handle('get-settings', () => loadSettings());
ipcMain.handle('get-app-info', () => ({
  version: app.getVersion(),
  platform: process.platform,
  packaged: app.isPackaged,
}));
ipcMain.handle('check-updates-now', async () => await checkAppUpdatesNow(true));
ipcMain.handle('save-settings', (_e, s) => {
  const merged = { ...loadSettings(), ...(s || {}) };
  saveSettings(merged);
  return { ok: true, settings: merged };
});

// Dual-Monitor IPC handlers
ipcMain.handle('dual-get-status', () => getDualStatus());
ipcMain.handle('dual-toggle', (_e, opts = {}) => {
  if (dualEnabled) return disableDualMode(true);
  return enableDualMode({ force: Boolean(opts && opts.force) });
});
ipcMain.handle('dual-swap', () => swapDualMonitors());
ipcMain.handle('dual-send', (event, msg) => {
  if (!msg || typeof msg !== 'object') return { ok: false };
  if (msg.type === 'open-file' && msg.file) {
    dualLastFile = msg.file;
    dualLastType = 'txt';
  } else if (msg.type === 'open-audio' && msg.file) {
    dualLastFile = msg.file;
    dualLastType = 'audio';
  } else if (msg.type === 'dual-book-enter' && msg.file) {
    dualLastFile = msg.file;
    dualLastType = 'txt';
  } else if (msg.type === 'focus-editor' && dualWindow && !dualWindow.isDestroyed()) {
    dualWindow.show();
    dualWindow.focus();
    return { ok: true };
  }
  const senderWin = BrowserWindow.fromWebContents(event.sender);
  const target = (senderWin === mainWindow) ? dualWindow : mainWindow;
  if (target && !target.isDestroyed()) {
    target.webContents.send('dual-message', msg);
    return { ok: true };
  }
  return { ok: false };
});

// Transcribe an audio file using Gemini API (PC-side transcription)
ipcMain.handle('transcribe-audio', async (_e, audioPath, title) => {
  try {
    const { GeminiClient } = require('./gemini-client.js');
    const { getLanguage } = require('./languages.js');
    const settings = loadSettings();
    const apiKeys = getConfiguredKeys(settings);
    const lang = getLanguage(settings.language);
    const res = await GeminiClient.transcribe(audioPath, (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('transcribe-progress', { title, status });
      }
    }, apiKeys, lang);
    const text = typeof res === 'string' ? res : (res.text || '');
    const segments = typeof res === 'object' && Array.isArray(res.segments) ? res.segments : [];
    const base = path.basename(audioPath).replace(/\.[^.]+$/, '');
    const txtPath = path.join(TRANSCRIPT_DIR, `${base}.txt`);
    fs.writeFileSync(txtPath, text, 'utf-8');
    saveOriginalSnapshot(txtPath, text);
    if (segments.length) {
      const segPath = path.join(TRANSCRIPT_DIR, `${base}_segments.json`);
      fs.writeFileSync(segPath, JSON.stringify(segments, null, 2), 'utf-8');
    }
    try { fs.unlinkSync(`${txtPath}.syncstale`); } catch {}
    // Push to cloud so phone sees it too
    await pushLocalFileToCloud(txtPath, base, 'txt', 'pc');
    return { ok: true, textPath: txtPath, text, segments };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

// Voice quality & distance analyzer (near/far + SNR + clarity → offline vs online recommendation)
ipcMain.handle('analyze-audio-quality', async (_e, audioPath) => {
  try {
    const { analyzeAudioFile } = require('./voice-analyzer.js');
    return await analyzeAudioFile(audioPath);
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

// Offline ASR: TinyASR INT4 Zipformer (~37 MiB gz, ~45x realtime on Apple Silicon) → txt + word-timed segments
ipcMain.handle('transcribe-audio-offline', async (_e, audioPath, title) => {
  const base = path.basename(audioPath).replace(/\.[^.]+$/, '');
  const send = (status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('transcribe-progress', { title, status });
    }
  };
  try {
    const { runTinyAsr } = require('./offline-asr.js');
    const { getLanguage } = require('./languages.js');
    const settings = loadSettings();
    const lang = getLanguage(settings.language);
    const res = await runTinyAsr(audioPath, {
      langCode: lang.code || 'ml',
      contextTitle: title || base,
      speakerLabel: `${lang.speaker || 'Speaker'} 1`,
      beam: 4,
      onProgress: send,
    });
    const text = res.text || '';
    const segments = Array.isArray(res.segments) ? res.segments : [];
    if (!text) return { ok: false, error: 'No speech recognized by TinyASR' };
    const txtPath = path.join(TRANSCRIPT_DIR, `${base}.txt`);
    fs.writeFileSync(txtPath, text, 'utf-8');
    saveOriginalSnapshot(txtPath, text);
    if (segments.length) {
      fs.writeFileSync(path.join(TRANSCRIPT_DIR, `${base}_segments.json`), JSON.stringify(segments, null, 2), 'utf-8');
    }
    try { fs.unlinkSync(`${txtPath}.syncstale`); } catch {}
    await pushLocalFileToCloud(txtPath, base, 'txt', 'pc');
    send(`Done (${res.wordCount || segments.length} words via TinyASR).`);
    return { ok: true, textPath: txtPath, text, segments, engine: 'tinyasr' };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

// Export DOCX + PDF
ipcMain.handle('export-docx-pdf', async (_e, { title, text, srcPath }) => {
  try {
    const base = path.basename(srcPath || title).replace(/\.[^.]+$/, '');
    const outDir = path.dirname(srcPath || TRANSCRIPT_DIR);
    const docxPath = path.join(outDir, `${base}.docx`);
    const pdfPath = path.join(outDir, `${base}.pdf`);
    writeDocx(title, text, docxPath);
    await writePdf(title, text, pdfPath);
    // Push both to cloud
    await pushLocalFileToCloud(docxPath, base, 'docx', 'pc');
    await pushLocalFileToCloud(pdfPath, base, 'pdf', 'pc');
    return { ok: true, docxPath, pdfPath };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

// Import external PDF/DOCX/TXT or Book Photos (JPG/PNG/WebP) with automatic Malayalam OCR
ipcMain.handle('import-file', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Import Document or Scan Book Photo(s)',
    filters: [
      { name: 'Documents & Book Photos', extensions: ['txt', 'docx', 'pdf', 'md', 'jpg', 'jpeg', 'png', 'webp', 'bmp'] },
      { name: 'Book Photos (OCR)', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp'] },
      { name: 'Documents', extensions: ['txt', 'docx', 'pdf', 'md'] },
    ],
    properties: ['openFile', 'multiSelections'],
  });
  if (res.canceled || !res.filePaths.length) return { ok: false };

  const settings = loadSettings();
  const keys = getConfiguredKeys(settings);
  const sendOcr = (status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('ocr-progress', { status });
    }
  };

  try {
    const first = res.filePaths[0];
    const firstExt = path.extname(first).toLowerCase();
    const isImages = ['.jpg', '.jpeg', '.png', '.webp', '.bmp'].includes(firstExt);
    let text = '';
    let baseName = path.basename(first, firstExt);

    if (isImages) {
      const { ocrImages } = require('./ocr-engine.js');
      const { getLanguage } = require('./languages.js');
      const lang = getLanguage(settings.language);
      const imgPaths = res.filePaths.filter(p => ['.jpg', '.jpeg', '.png', '.webp', '.bmp'].includes(path.extname(p).toLowerCase()));
      if (imgPaths.length > 1) baseName = `${baseName}_OCR_${imgPaths.length}pages`;
      text = await ocrImages(imgPaths, sendOcr, keys, lang);
    } else if (firstExt === '.txt' || firstExt === '.md') {
      text = fs.readFileSync(first, 'utf-8');
    } else if (firstExt === '.docx') {
      text = await extractDocxText(first);
    } else if (firstExt === '.pdf') {
      text = await extractPdfText(first);
      const { getLanguage } = require('./languages.js');
      const lang = getLanguage(settings.language);
      const malChars = (text.match(/[\u0D00-\u0D7F]/g) || []).length;
      if (text.trim().length < 40 || (lang.code === 'ml' && malChars === 0 && text.trim().length < 150)) {
        const { ocrPdf } = require('./ocr-engine.js');
        text = await ocrPdf(first, sendOcr, keys, lang);
      }
    }

    if (!text || !text.trim()) return { ok: false, error: 'No readable text found' };
    const txtPath = path.join(TRANSCRIPT_DIR, `${baseName}.txt`);
    fs.writeFileSync(txtPath, text.trim(), 'utf-8');
    await pushLocalFileToCloud(txtPath, baseName, 'txt', 'pc');
    sendOcr('');
    return { ok: true, path: txtPath, name: baseName + '.txt' };
  } catch (err) {
    sendOcr('');
    return { ok: false, error: String(err.message || err) };
  }
});

// Addon: Scan Book Photo(s) or PDF and return text to insert at cursor
ipcMain.handle('ocr-append', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Scan Book Page(s) or PDF (OCR)',
    filters: [
      { name: 'Book Photos & PDFs', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'pdf'] },
    ],
    properties: ['openFile', 'multiSelections'],
  });
  if (res.canceled || !res.filePaths.length) return { ok: false };
  const settings = loadSettings();
  const keys = getConfiguredKeys(settings);
  const sendOcr = (status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('ocr-progress', { status });
    }
  };
  try {
    const first = res.filePaths[0];
    const ext = path.extname(first).toLowerCase();
    let text = '';
    const { getLanguage } = require('./languages.js');
    const lang = getLanguage(settings.language);
    if (ext === '.pdf') {
      const { ocrPdf } = require('./ocr-engine.js');
      text = await ocrPdf(first, sendOcr, keys, lang);
    } else {
      const { ocrImages } = require('./ocr-engine.js');
      text = await ocrImages(res.filePaths, sendOcr, keys, lang);
    }
    sendOcr('');
    return { ok: true, text };
  } catch (err) {
    sendOcr('');
    return { ok: false, error: String(err.message || err) };
  }
});

// AI Book Cleanup ('spelling' | 'narrative')
ipcMain.handle('clean-transcript', async (_e, { text, mode }) => {
  try {
    const { cleanTranscriptForBook } = require('./ocr-engine.js');
    const { getLanguage } = require('./languages.js');
    const settings = loadSettings();
    const cleaned = await cleanTranscriptForBook(text, mode, null, getConfiguredKeys(settings), getLanguage(settings.language));
    return { ok: true, text: cleaned };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('rewrite-for-book', async (_e, { selectedText, contextBefore, contextAfter, fullDocument = false }) => {
  try {
    const { rewriteSelectionForBook } = require('./ocr-engine.js');
    const { getLanguage } = require('./languages.js');
    const settings = loadSettings();
    const lang = getLanguage(settings.language);
    const rewritten = await rewriteSelectionForBook(
      { selectedText, contextBefore, contextAfter, lang, fullDocument: Boolean(fullDocument) },
      null,
      getConfiguredKeys(settings)
    );
    return { ok: true, text: rewritten.trim() };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

// Automatic Version Snapshots (safety backup before big edits/cleanups)
const SNAP_DIR = path.join(DOCS_DIR, '.snapshots');
function getSnapFolder(filePath) {
  const base = path.basename(filePath, path.extname(filePath)).replace(/[\\/:*?"<>|]/g, '_');
  const dir = path.join(SNAP_DIR, base);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function saveOriginalSnapshot(filePath, text) {
  try {
    if (!filePath || typeof text !== 'string' || !text.length) return;
    const dir = getSnapFolder(filePath);
    const origPath = path.join(dir, '__original.txt');
    if (!fs.existsSync(origPath)) {
      fs.writeFileSync(origPath, text, 'utf-8');
    }
  } catch {}
}
ipcMain.handle('save-snapshot', async (_e, filePath, text) => {
  try {
    if (!filePath || !text) return { ok: false };
    saveOriginalSnapshot(filePath, text);
    const dir = getSnapFolder(filePath);
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.txt') && f !== '__original.txt').sort();
    // Skip if identical to latest snapshot
    if (files.length) {
      const latest = fs.readFileSync(path.join(dir, files[files.length - 1]), 'utf-8');
      if (latest === text) return { ok: true, skipped: true };
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.writeFileSync(path.join(dir, `${stamp}.txt`), text, 'utf-8');
    // Keep last 15 snapshots (never delete __original.txt)
    while (files.length >= 15) {
      const oldest = files.shift();
      try { fs.unlinkSync(path.join(dir, oldest)); } catch {}
    }
    return { ok: true };
  } catch { return { ok: false }; }
});
ipcMain.handle('get-original-snapshot', async (_e, filePath) => {
  try {
    if (!filePath) return { ok: false };
    const dir = getSnapFolder(filePath);
    const origPath = path.join(dir, '__original.txt');
    if (fs.existsSync(origPath)) {
      return { ok: true, text: fs.readFileSync(origPath, 'utf-8'), source: 'original' };
    }
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.txt') && f !== '__original.txt').sort();
    if (files.length) {
      const oldestPath = path.join(dir, files[0]);
      const oldestText = fs.readFileSync(oldestPath, 'utf-8');
      fs.writeFileSync(origPath, oldestText, 'utf-8');
      return { ok: true, text: oldestText, source: 'oldest-snapshot' };
    }
    return { ok: false, error: 'No original transcription saved yet' };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});
ipcMain.handle('list-snapshots', async (_e, filePath) => {
  try {
    const dir = getSnapFolder(filePath);
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.txt') && f !== '__original.txt').sort().reverse();
    return files.map(f => {
      const full = path.join(dir, f);
      const st = fs.statSync(full);
      const txt = fs.readFileSync(full, 'utf-8');
      return { name: f, path: full, mtime: st.mtimeMs, words: txt.trim() ? txt.trim().split(/\s+/).length : 0, preview: txt.slice(0, 120) };
    });
  } catch { return []; }
});
ipcMain.handle('restore-snapshot', async (_e, snapPath) => {
  try { return { ok: true, text: fs.readFileSync(snapPath, 'utf-8') }; }
  catch (err) { return { ok: false, error: String(err) }; }
});

// Merge multiple transcripts/OCR chapters into one document
ipcMain.handle('merge-transcripts', async (_e, { paths, newTitle }) => {
  try {
    if (!Array.isArray(paths) || paths.length < 2) return { ok: false, error: 'Select at least 2 transcripts' };
    const safeTitle = String(newTitle || 'Merged_Chapter').replace(/[\\/:*?"<>|\u200B]/g, '_').trim();
    const parts = [];
    for (const p of paths) {
      if (!fs.existsSync(p)) continue;
      const base = path.basename(p, path.extname(p));
      const content = fs.readFileSync(p, 'utf-8').trim();
      if (content) parts.push(`# ${base}\n\n${content}`);
    }
    const merged = parts.join('\n\n');
    const outPath = path.join(TRANSCRIPT_DIR, `${safeTitle}.txt`);
    fs.writeFileSync(outPath, merged, 'utf-8');
    await pushLocalFileToCloud(outPath, safeTitle, 'txt', 'pc');
    return { ok: true, path: outPath, name: `${safeTitle}.txt` };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

// Kerala DTP Export (A4 / A5 Book PDF + Unicode DOCX or ML-TTKarthika RTF)
ipcMain.handle('export-dtp', async (_e, { title, text, srcPath, pageSize = 'A5', format = 'mltt' }) => {
  try {
    const base = path.basename(srcPath || title).replace(/\.[^.]+$/, '');
    const outDir = path.dirname(srcPath || TRANSCRIPT_DIR);
    const outFiles = [];
    if (format === 'mltt') {
      const { writeMlttRtf } = require('./mltt-converter.js');
      const rtfPath = path.join(outDir, `${base}_MLTT_DTP.rtf`);
      writeMlttRtf(title, text, rtfPath);
      outFiles.push(rtfPath);
    } else {
      const docxPath = path.join(outDir, `${base}.docx`);
      writeDocx(title, text, docxPath);
      outFiles.push(docxPath);
    }
    const pdfPath = path.join(outDir, `${base}_${pageSize}_Book.pdf`);
    await writePdf(title, text, pdfPath, pageSize);
    outFiles.push(pdfPath);
    return { ok: true, files: outFiles };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

const { pathToFileURL, fileURLToPath } = require('url');

function saveBookAssetFromFile(srcImagePath) {
  const ext = path.extname(srcImagePath || '.png').toLowerCase() || '.png';
  const safeName = `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`;
  const dest = path.join(BOOK_ASSETS_DIR, safeName);
  fs.copyFileSync(srcImagePath, dest);
  return { ok: true, assetPath: dest, fileUrl: pathToFileURL(dest).href };
}

ipcMain.handle('pick-book-image', async () => {
  try {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Image to Place on Page',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }],
    });
    if (res.canceled || !res.filePaths.length) return { ok: false, canceled: true };
    return saveBookAssetFromFile(res.filePaths[0]);
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('save-book-asset', async (_e, { srcImagePath, base64, name }) => {
  try {
    if (srcImagePath && fs.existsSync(srcImagePath)) {
      return saveBookAssetFromFile(srcImagePath);
    }
    if (base64) {
      const m = /^data:image\/([a-z0-9+]+);base64,(.+)$/i.exec(base64);
      const ext = m ? `.${m[1].replace('jpeg', 'jpg')}` : (path.extname(name || '.png') || '.png');
      const raw = m ? m[2] : base64;
      const safeName = `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`;
      const dest = path.join(BOOK_ASSETS_DIR, safeName);
      fs.writeFileSync(dest, Buffer.from(raw, 'base64'));
      return { ok: true, assetPath: dest, fileUrl: pathToFileURL(dest).href };
    }
    return { ok: false, error: 'No image data provided' };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

function bookDesignPath(srcPath) {
  if (!srcPath) return null;
  return `${srcPath}.bookdesign.json`;
}

ipcMain.handle('load-book-design', async (_e, srcPath) => {
  try {
    const dp = bookDesignPath(srcPath);
    if (!dp || !fs.existsSync(dp)) return { ok: true, design: null };
    const data = JSON.parse(fs.readFileSync(dp, 'utf-8'));
    return { ok: true, design: data };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('save-book-design', async (_e, srcPath, design) => {
  try {
    const dp = bookDesignPath(srcPath);
    if (!dp) return { ok: false, error: 'Missing transcript path' };
    fs.writeFileSync(dp, JSON.stringify(design, null, 2), 'utf-8');
    return { ok: true, path: dp };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

function inlineLocalImages(html) {
  return String(html || '').replace(/(<img\b[^>]*?\bsrc=["'])(file:\/\/\/[^"']+)(["'])/gi, (full, pre, urlStr, post) => {
    try {
      const localPath = fileURLToPath(urlStr);
      if (!fs.existsSync(localPath)) return full;
      const ext = path.extname(localPath).toLowerCase().slice(1);
      const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
        : ext === 'webp' ? 'image/webp'
        : ext === 'bmp' ? 'image/bmp' : 'image/png';
      const b64 = fs.readFileSync(localPath).toString('base64');
      return `${pre}data:${mime};base64,${b64}${post}`;
    } catch {
      return full;
    }
  });
}

// Press-ready 1:1 WYSIWYG Book PDF Export (uses exact pages from 3D Book View)
ipcMain.handle('export-book-pdf', async (_e, { title, srcPath, pages, spec }) => {
  try {
    if (!Array.isArray(pages) || !pages.length) return { ok: false, error: 'No pages to export' };
    const base = path.basename(srcPath || title).replace(/\.[^.]+$/, '');
    const outDir = path.dirname(srcPath || TRANSCRIPT_DIR);
    const outPath = path.join(outDir, `${base}_${spec.code || 'Book'}_PrintReady.pdf`);

    const titleAlign = spec.titleAlign || 'center';
    const textAlign = spec.textAlign || 'justify';
    const titleGapPt = Number(spec.titleGapPt ?? 16);
    const paraGapPt = Number(spec.paraGapPt ?? 1.5);
    const paraIndentEm = Number(spec.paraIndentEm ?? 1.5);
    const badgeDisp = spec.showBadge === false ? 'display:none;' : `justify-content:${titleAlign === 'left' ? 'flex-start' : titleAlign === 'right' ? 'flex-end' : 'center'};`;
    const showHeader = spec.showHeader !== false;

    const pageHtmls = pages.map((p, idx) => {
      const num = idx + 1;
      const isLeft = num % 2 === 0;
      const chClass = p.isChapter ? ' is-chapter' : '';
      return `
        <section class="print-page ${isLeft ? 'verso' : 'recto'}${chClass}">
          ${showHeader ? `<div class="p-head">${esc(p.header || title)}</div>` : ''}
          <div class="p-body">${inlineLocalImages(p.html)}</div>
          <div class="p-foot"><span class="p-foot-bar"></span><span class="p-foot-orn"><span class="p-foot-lines"></span><span class="p-foot-num">${num}</span><span class="p-foot-lines"></span></span><span class="p-foot-bar"></span></div>
        </section>`;
    }).join('\n');

    const meeraUrl = pathToFileURL(path.join(__dirname, 'app', 'fonts', 'Meera-Regular.ttf')).href;
    const notoRegUrl = pathToFileURL(path.join(__dirname, 'app', 'fonts', 'NotoSansMalayalam-Regular.ttf')).href;
    const notoBoldUrl = pathToFileURL(path.join(__dirname, 'app', 'fonts', 'NotoSansMalayalam-Bold.ttf')).href;

    const fullHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
      @font-face { font-family: 'Meera'; src: url('${meeraUrl}') format('truetype'); font-weight: 400; font-style: normal; }
      @font-face { font-family: 'Noto Sans Malayalam'; src: url('${notoRegUrl}') format('truetype'); font-weight: 400; font-style: normal; }
      @font-face { font-family: 'Noto Sans Malayalam'; src: url('${notoBoldUrl}') format('truetype'); font-weight: 700; font-style: normal; }
      @page { size: ${spec.wMm}mm ${spec.hMm}mm; margin: 0; }
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; background: #fff; color: #111;
        font-family: 'Meera', 'Noto Sans Malayalam', 'Nirmala UI', sans-serif; }
      .print-page {
        width: ${spec.wMm}mm; height: ${spec.hMm}mm;
        padding: ${spec.padTopMm}mm ${spec.padSideMm}mm ${spec.padBotMm}mm ${spec.padSideMm}mm;
        display: flex; flex-direction: column;
        page-break-after: always; break-after: page; overflow: hidden;
      }
      .print-page:last-child { page-break-after: auto; break-after: auto; }
      .p-head {
        font-size: 8.5pt; font-weight: 700; color: #111;
        text-align: center; padding-bottom: 1.5mm; flex-shrink: 0;
        border-bottom: 0.28mm solid #222; margin-bottom: 3.5mm;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .print-page.is-chapter .p-head { display: none; }
      .p-body {
        flex: 1; overflow: hidden;
        font-size: ${spec.fontPt}pt; line-height: ${spec.lineHeight};
        text-align: ${textAlign};
      }
      .p-body p { margin: 0 0 ${paraGapPt}pt 0; text-indent: ${paraIndentEm}em; }
      .p-body p.cont { text-indent: 0; }
      .p-body p.ch-epigraph { font-size: ${Math.max(8, spec.fontPt - 0.8)}pt; text-align: center; text-indent: 0; margin: 1mm 0 5mm; line-height: 1.5; }
      .p-body .ch-badge-wrap { display: flex; margin: 2mm 0 5mm; ${badgeDisp} }
      .p-body .ch-badge {
        display: inline-flex; align-items: center; justify-content: center;
        min-width: 9mm; height: 11mm; padding: 0 2.5mm;
        background: #fff; border: 0.4mm solid #111;
        font-size: ${spec.fontPt + 5}pt; font-weight: 700; color: #111; line-height: 1;
        transform: rotate(-2deg);
        box-shadow: -1.1mm 1.1mm 0 #111;
      }
      .p-body h2 { font-size: ${spec.fontPt + 3.5}pt; font-weight: 700; margin: 1mm 0 ${titleGapPt}pt; text-align: ${titleAlign}; line-height: 1.35; }
      .p-body .book-sub { font-size: ${spec.fontPt - 0.5}pt; color: #444; font-style: italic; text-align: center; text-indent: 0; margin-bottom: 10pt; }
      .p-body .sp { font-weight: 700; }
      .p-body strong, .p-body b { font-weight: 700; }
      .p-body em, .p-body i { font-style: italic; }
      .p-body u { text-decoration: underline; text-underline-offset: 2pt; }
      .p-body .al-left { text-align: left !important; }
      .p-body .al-center { text-align: center !important; text-indent: 0 !important; }
      .p-body .al-right { text-align: right !important; text-indent: 0 !important; }
      .p-body .al-justify { text-align: justify !important; }
      .p-body .bk-pagebreak { display: none; }
      .p-body .bk-fsp { width: 0; padding: 0; margin: 0; pointer-events: none; }
      .p-body .bk-fsp.r { float: right; clear: right; }
      .p-body .bk-fsp.l { float: left; clear: left; }
      .p-body figure.bk-fig { margin: 0; padding: 0; break-inside: avoid; }
      .p-body figure.bk-fig.wrap-left { float: left; clear: left; margin: 3pt 10pt 6pt 0; }
      .p-body figure.bk-fig.wrap-right { float: right; clear: right; margin: 3pt 0 6pt 10pt; }
      .p-body figure.bk-fig.wrap-center { float: none; clear: both; margin: 8pt auto 10pt; display: block; text-align: center; }
      .p-body figure.bk-fig img { display: block; width: 100%; height: auto; object-fit: cover; }
      .p-body figure.bk-fig.has-border img { border: 0.35mm solid #222; padding: 1mm; background: #fff; }
      .p-body figure.bk-fig figcaption { font-size: ${Math.max(7.5, spec.fontPt - 1.2)}pt; color: #444; text-align: center; font-style: italic; margin-top: 2pt; line-height: 1.3; }
      .p-foot {
        display: flex; align-items: center; gap: 1.8mm;
        padding-top: 2.5mm; flex-shrink: 0;
      }
      .p-foot-bar { flex: 1; height: 3mm; background: #B8B6B2; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .p-foot-orn { display: inline-flex; align-items: center; gap: 0.6mm; flex-shrink: 0; }
      .p-foot-lines { width: 1.1mm; height: 5.8mm; border-left: 0.28mm solid #222; border-right: 0.28mm solid #222; }
      .p-foot-num {
        min-width: 6.2mm; height: 5.8mm; padding: 0 1mm;
        border: 0.28mm solid #222; border-radius: 50%;
        display: inline-flex; align-items: center; justify-content: center;
        font-size: 8.5pt; font-weight: 600; color: #111; font-variant-numeric: tabular-nums;
      }
    </style></head><body>${pageHtmls}</body></html>`;

    const tmpHtml = path.join(os.tmpdir(), `air_book_${Date.now()}.html`);
    fs.writeFileSync(tmpHtml, fullHtml, 'utf-8');
    let printWin = null;
    try {
      printWin = new BrowserWindow({
        show: false,
        width: 800,
        height: 1100,
        webPreferences: { contextIsolation: true, nodeIntegration: false },
      });
      await printWin.loadFile(tmpHtml);
      await printWin.webContents.executeJavaScript('document.fonts.ready.then(() => true)').catch(() => {});
      const pdfBuf = await printWin.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
        margins: { marginType: 'none' },
        pageSize: { width: spec.wMm / 25.4, height: spec.hMm / 25.4 },
      });
      fs.writeFileSync(outPath, pdfBuf);
    } finally {
      try { if (printWin && !printWin.isDestroyed()) printWin.destroy(); } catch {}
      try { fs.unlinkSync(tmpHtml); } catch {}
    }
    return { ok: true, path: outPath };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

async function extractDocxText(docxPath) {
  const AdmZip = require('adm-zip');
  const zip = new AdmZip(docxPath);
  const entry = zip.getEntry('word/document.xml');
  if (!entry) return '';
  const xml = entry.getData().toString('utf-8');

  const decodeEntities = (s) => s
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'");

  // Helper to collapse letter-spaced / tracked-out headers (e.g. "A U D I O   T R A N S C R I P T")
  const fixTrackedSpacing = (line) => {
    const tokens = line.trim().split(/\s+/);
    if (tokens.length >= 6) {
      const shortCount = tokens.filter(t => t.length <= 2 && !/^\d+$/.test(t)).length;
      if (shortCount / tokens.length >= 0.7) {
        // Re-join runs separated by single spaces, keeping double/triple spaces as word breaks
        return line
          .replace(/ {2,}/g, '\u0001')
          .replace(/ (?=\S)/g, '')
          .replace(/\u0001/g, ' ')
          .trim();
      }
    }
    return line.replace(/[ \t]{2,}/g, ' ').trim();
  };

  const rawParas = xml.split(/<\/w:p>/);
  const outParas = [];

  for (const pXml of rawParas) {
    if (!pXml.includes('<w:t')) continue;
    const withBreaks = pXml
      .replace(/<w:br[^>]*\/>/g, '\n')
      .replace(/<w:tab[^>]*\/>/g, ' ');
    const textParts = [];
    const tRegex = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g;
    let m;
    while ((m = tRegex.exec(withBreaks)) !== null) {
      textParts.push(decodeEntities(m[1]));
    }
    let line = fixTrackedSpacing(textParts.join(''));
    if (!line) continue;

    // Skip decorative export banner if re-importing an exported transcript
    if (/^(AUDIO TRANSCRIPT|ഓഡിയോ\s*സംഭാഷണം\s*[•·]?\s*ലിഖിതരൂപം)/i.test(line)) continue;

    // Restore bold **Speaker:** formatting for dialogue turns
    if (!line.startsWith('**')) {
      const spMatch = /^(വ്യക്തി\s*\d+|Speaker\s*\d+|[^\d:\n]{2,24}):\s+(.+)$/.exec(line);
      if (spMatch) {
        line = `**${spMatch[1].trim()}:** ${spMatch[2].trim()}`;
      }
    }
    outParas.push(line);
  }

  return outParas.join('\n\n').trim();
}

async function extractPdfText(pdfPath) {
  // Use Edge headless pdftotext via simple approach: read raw + strip — limited but works for text PDFs
  // Better: use Electron's own pdf viewer is overkill; try simple regex extraction
  const buf = fs.readFileSync(pdfPath);
  const raw = buf.toString('latin1');
  const texts = [];
  const regex = /\(((?:\\\)|\\\(|[^()])*)\)\s*Tj/g;
  let m;
  while ((m = regex.exec(raw)) !== null) {
    texts.push(m[1].replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\\\/g, '\\'));
  }
  const joined = texts.join(' ');
  // Try to decode UTF-16 Malayalam if present
  try {
    const decoded = decodeURIComponent(joined.replace(/%/g, '%'));
    return decoded.length > 20 ? decoded : joined;
  } catch { return joined; }
}

function getFfmpegPath() {
  try {
    const p = require('ffmpeg-static');
    if (p) {
      const unpacked = p.replace('app.asar', 'app.asar.unpacked');
      if (fs.existsSync(unpacked)) return unpacked;
      if (fs.existsSync(p)) return p;
    }
  } catch {}
  const fallbacks = [
    path.join(__dirname, 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'),
    '/opt/homebrew/bin/ffmpeg',
    '/usr/local/bin/ffmpeg',
  ];
  return fallbacks.find((f) => fs.existsSync(f)) || '';
}

ipcMain.handle('save-recorded-audio', async (_e, { title, ext, bytes, uploadCloud }) => {
  try {
    const safeBase = String(title || `Recording_${Date.now()}`).replace(/[\\/:*?"<>|\u200B]/g, '_').trim().slice(0, 120) || `Recording_${Date.now()}`;
    const rawExt = String(ext || 'webm').toLowerCase().replace(/[^a-z0-9]/g, '') || 'webm';
    const buf = Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    if (!buf.length) return { ok: false, error: 'Empty recording buffer' };
    fs.mkdirSync(AUDIO_DIR, { recursive: true });

    let destPath = path.join(AUDIO_DIR, `${safeBase}.m4a`);
    let finalKind = 'm4a';
    const tmpIn = path.join(os.tmpdir(), `air_rec_${Date.now()}.${rawExt}`);
    fs.writeFileSync(tmpIn, buf);

    const ffmpeg = getFfmpegPath();
    let converted = false;
    if (ffmpeg && rawExt !== 'm4a') {
      try {
        if (fs.existsSync(destPath)) destPath = path.join(AUDIO_DIR, `${safeBase}_${Date.now()}.m4a`);
        await new Promise((resolve, reject) => {
          execFile(ffmpeg, ['-y', '-i', tmpIn, '-c:a', 'aac', '-b:a', '96k', '-ar', '44100', '-movflags', '+faststart', destPath],
            { timeout: 120000 }, (err) => err ? reject(err) : resolve());
        });
        converted = fs.existsSync(destPath) && fs.statSync(destPath).size > 0;
      } catch (e) {
        console.warn('ffmpeg m4a convert fallback:', e.message);
      }
    }
    if (!converted) {
      finalKind = rawExt;
      destPath = path.join(AUDIO_DIR, `${safeBase}.${rawExt}`);
      if (fs.existsSync(destPath)) destPath = path.join(AUDIO_DIR, `${safeBase}_${Date.now()}.${rawExt}`);
      fs.copyFileSync(tmpIn, destPath);
    }
    try { fs.unlinkSync(tmpIn); } catch {}

    const st = fs.statSync(destPath);
    const name = path.basename(destPath);
    const finalTitle = path.basename(destPath, path.extname(destPath));
    if (uploadCloud) {
      pushLocalFileToCloud(destPath, finalTitle, finalKind, 'pc').catch(() => {});
    }
    return { ok: true, file: { name, path: destPath, dir: AUDIO_DIR, type: 'audio', size: st.size, mtime: st.mtimeMs } };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

ipcMain.handle('reveal-file', async (_e, p) => {
  if (!isAllowedAppPath(p)) return false;
  shell.showItemInFolder(p);
  return true;
});
ipcMain.handle('rename-file', async (_e, p, newName) => {
  if (!isAllowedAppPath(p)) return { ok: false, error: 'Access denied' };
  try {
    const dir = path.dirname(p);
    const ext = path.extname(p);
    const oldBase = path.basename(p, ext);
    const safe = newName.replace(/[\\/:*?"<>|\u200B]/g, '_').trim();
    if (!safe) return { ok: false, error: 'Invalid name' };
    const newPath = path.join(dir, safe + ext);
    if (fs.existsSync(newPath)) return { ok: false, error: 'A file with that name exists' };
    fs.renameSync(p, newPath);
    // Tombstone old name so cloud sync doesn't resurrect it as a duplicate
    if (ext) tombstone(oldBase, ext.slice(1).toLowerCase());
    const newKind = ext.slice(1).toLowerCase();
    if (newKind) pushLocalFileToCloud(newPath, safe, newKind, 'pc');

    // Also rename sibling transcript/export/segment twins so links don't break
    for (const targetDir of [TRANSCRIPT_DIR, AUDIO_DIR]) {
      for (const sExt of ['.txt', '.docx', '.pdf', '_segments.json']) {
        const oldSib = path.join(targetDir, oldBase + sExt);
        const newSib = path.join(targetDir, safe + sExt);
        if (oldSib !== p && fs.existsSync(oldSib) && !fs.existsSync(newSib)) {
          try {
            fs.renameSync(oldSib, newSib);
            if (sExt !== '_segments.json') {
              tombstone(oldBase, sExt.slice(1));
              pushLocalFileToCloud(newSib, safe, sExt.slice(1), 'pc');
            }
          } catch {}
        }
      }
    }
    return { ok: true, path: newPath };
  } catch (err) { return { ok: false, error: String(err) }; }
});
ipcMain.handle('delete-file', async (_e, p) => {
  if (!isAllowedAppPath(p)) return { ok: false, error: 'Access denied' };
  try {
    if (fs.existsSync(p)) fs.unlinkSync(p);
    const ext = path.extname(p).toLowerCase();
    const base = path.basename(p, ext);
    if (['.txt', '.docx', '.pdf'].includes(ext)) {
      for (const k of ['txt', 'docx', 'pdf']) {
        const sibling = path.join(path.dirname(p), `${base}.${k}`);
        if (fs.existsSync(sibling)) { try { fs.unlinkSync(sibling); } catch {} }
        tombstone(base, k);
      }
      const segFile = path.join(path.dirname(p), `${base}_segments.json`);
      if (fs.existsSync(segFile)) { try { fs.unlinkSync(segFile); } catch {} }
    } else if (['.m4a', '.mp3', '.wav', '.aac', '.ogg', '.flac'].includes(ext)) {
      // Tombstone deleted audio so pollCloud doesn't re-download it
      tombstone(base, ext.slice(1));
    }
    return { ok: true };
  } catch (err) { return { ok: false, error: String(err) }; }
});
function isSafeExternalUrl(raw) {
  try {
    const u = new URL(String(raw || ''));
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch { return false; }
}

function isAllowedAppPath(rawPath) {
  try {
    if (!rawPath || typeof rawPath !== 'string') return false;
    const resolved = path.resolve(rawPath);
    const roots = [DOCS_DIR, AUDIO_DIR, TRANSCRIPT_DIR, INBOX_DIR, os.tmpdir()].filter(Boolean).map((r) => path.resolve(r));
    return roots.some((root) => resolved === root || resolved.startsWith(root + path.sep));
  } catch { return false; }
}

app.on('web-contents-created', (_e, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (ev, url) => {
    if (!String(url || '').startsWith('file://')) {
      ev.preventDefault();
      if (isSafeExternalUrl(url)) shell.openExternal(url);
    }
  });
});

ipcMain.handle('open-external', async (_e, url) => {
  if (!isSafeExternalUrl(url)) return false;
  await shell.openExternal(url);
  return true;
});
ipcMain.handle('save-as', async (_e, { srcPath, defaultName }) => {
  const res = await dialog.showSaveDialog(mainWindow, {
    title: 'Save File',
    defaultPath: path.join(os.homedir(), 'Downloads', defaultName || path.basename(srcPath)),
  });
  if (res.canceled || !res.filePath) return { ok: false };
  fs.copyFileSync(srcPath, res.filePath);
  return { ok: true, path: res.filePath };
});
ipcMain.handle('cloud-status-now', async () => { lastSyncMs = 0; await pollCloud(); return { ok: true }; });
ipcMain.handle('get-local-ip', () => {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return '127.0.0.1';
});

ipcMain.handle('push-edit', async (_e, { title, text }) => {
  try {
    const buf = Buffer.from(text, 'utf-8');
    await cloudRequest(`/upload?title=${encodeURIComponent(title)}&kind=txt&origin=pc`, {
      method: 'POST', body: buf, headers: { 'Content-Type': 'application/octet-stream' },
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

// ---------- Proofread editor ----------
const { crossValidate } = require('./gemini-crossvalidate.js');

ipcMain.handle('open-proofread', async (_e, sessionData) => {
  const safeSessTitle = String(sessionData.title || 'session').replace(/[\\/:*?"<>|\u200B]/g, '_').slice(0, 100);
  const win = new BrowserWindow({
    width: 1400, height: 950, minWidth: 1000, minHeight: 700,
    backgroundColor: '#070708',
    title: `Proofread — ${safeSessTitle}`,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, 'app', 'proofread.html'));

  // Preprocess audio with ffmpeg (denoise + normalize)
  // Enhanced wav is a working file — keep it OUT of the recordings folder
  const enhancedPath = path.join(os.tmpdir(), `air_enhanced_${safeSessTitle}_16k.wav`);
  const ffmpeg = getFfmpegPath();

  // Send data to proofread window once it's ready
  win.webContents.on('did-finish-load', () => {
    win.webContents.send('proofread-session', {
      session: { title: sessionData.title, durationMs: sessionData.durationMs || 0 },
      segments: sessionData.segments || [],
      audioPath: sessionData.audioPath,
      enhancedAudioPath: enhancedPath,
      liveDraftText: sessionData.liveDraftText || '',
      offlineAsrText: sessionData.offlineAsrText || '',
      savePath: sessionData.savePath || path.join(TRANSCRIPT_DIR, `${sessionData.title}.txt`),
    });
  });

  // Run ffmpeg preprocessing in background (for Gemini upload)
  if (fs.existsSync(ffmpeg) && fs.existsSync(sessionData.audioPath) && !fs.existsSync(enhancedPath)) {
    execFile(ffmpeg, ['-y', '-i', sessionData.audioPath,
      '-af', 'afftdn,loudnorm=I=-16:TP=-1.5:LRA=11,highpass=f=90',
      '-ar', '16000', '-ac', '1', '-sample_fmt', 's16', enhancedPath],
      { timeout: 600000 }, (err) => {
        if (!err && win && !win.isDestroyed()) {
          win.webContents.send('proofread-session', {
            session: { title: sessionData.title, durationMs: sessionData.durationMs || 0 },
            segments: sessionData.segments || [],
            audioPath: sessionData.audioPath,
            enhancedAudioPath: enhancedPath,
            liveDraftText: sessionData.liveDraftText || '',
            offlineAsrText: sessionData.offlineAsrText || '',
            savePath: sessionData.savePath || path.join(TRANSCRIPT_DIR, `${sessionData.title}.txt`),
          });
        }
      });
  }

  return { ok: true };
});

ipcMain.handle('save-segments', async (_e, txtPath, segments) => {
  try {
    const segPath = txtPath.replace(/\.txt$/i, '_segments.json');
    fs.writeFileSync(segPath, JSON.stringify(segments || [], null, 2), 'utf-8');
    return { ok: true, path: segPath };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

// Smart phonetic transliteration lookup via Google Input Tools (uses selected Region & Language)
ipcMain.handle('manglish-suggest', async (_e, word) => {
  if (!word || !/^[A-Za-z]{1,40}$/.test(word)) return { ok: false, candidates: [] };
  const { getLanguage } = require('./languages.js');
  const lang = getLanguage(loadSettings().language);
  if (!lang.itc) return { ok: false, candidates: [] };
  return new Promise((resolve) => {
    const https = require('https');
    const url = `https://inputtools.google.com/request?text=${encodeURIComponent(word)}&itc=${encodeURIComponent(lang.itc)}&num=5&cp=0&cs=1&ie=utf-8&oe=utf-8&app=demopage`;
    const req = https.get(url, { timeout: 900 }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        try {
          const json = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
          if (json[0] === 'SUCCESS' && json[1]?.[0]?.[1]) {
            return resolve({ ok: true, candidates: json[1][0][1] });
          }
        } catch {}
        resolve({ ok: false, candidates: [] });
      });
    });
    req.on('error', () => resolve({ ok: false, candidates: [] }));
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, candidates: [] }); });
  });
});

// Fast Mic Voice Dictation via Gemini inline audio
ipcMain.handle('dictate-audio', async (_e, { audioBase64, mimeType, glossaryTerms, contextTail }) => {
  try {
    const { GeminiClient } = require('./gemini-client.js');
    const { getLanguage } = require('./languages.js');
    const settings = loadSettings();
    const text = await GeminiClient.dictate(audioBase64, mimeType, glossaryTerms, contextTail, getConfiguredKeys(settings), getLanguage(settings.language));
    return { ok: true, text };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

// Speech-block alignment using ffmpeg silencedetect (~1s for 30min audio)
ipcMain.handle('align-transcript', async (_e, audioPath, txtPath) => {
  try {
    if (!audioPath || !fs.existsSync(audioPath) || !txtPath || !fs.existsSync(txtPath)) {
      return { ok: false, error: 'Missing audio or transcript file' };
    }
    const ffmpeg = getFfmpegPath();
    if (!fs.existsSync(ffmpeg)) return { ok: false, error: 'ffmpeg not found' };

    const stderr = await new Promise((resolve) => {
      execFile(ffmpeg, ['-i', audioPath, '-af', 'silencedetect=noise=-32dB:d=0.35', '-f', 'null', '-'],
        { timeout: 60000, maxBuffer: 16 * 1024 * 1024 }, (_err, _out, errOut) => {
          resolve(String(errOut || ''));
        });
    });

    // Parse total duration
    let totalDur = 0;
    const durMatch = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr);
    if (durMatch) {
      totalDur = Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]);
    }

    // Parse silence intervals
    const silences = [];
    let curStart = null;
    for (const line of stderr.split('\n')) {
      const sm = /silence_start:\s*([\d.]+)/.exec(line);
      if (sm) curStart = parseFloat(sm[1]);
      const em = /silence_end:\s*([\d.]+)/.exec(line);
      if (em) {
        const end = parseFloat(em[1]);
        silences.push({ start: curStart !== null ? curStart : 0, end });
        curStart = null;
      }
    }
    if (curStart !== null && totalDur > curStart) {
      silences.push({ start: curStart, end: totalDur });
    }

    // Build speech intervals (complement of silences)
    const speech = [];
    let cursor = 0;
    for (const s of silences) {
      if (s.start - cursor > 0.15) speech.push({ start: cursor, end: s.start });
      cursor = Math.max(cursor, s.end);
    }
    if (totalDur - cursor > 0.15) speech.push({ start: cursor, end: totalDur });
    if (!speech.length && totalDur > 0) speech.push({ start: 0, end: totalDur });
    if (!speech.length) return { ok: false, error: 'Could not determine audio duration' };

    const totalSpeech = speech.reduce((acc, iv) => acc + (iv.end - iv.start), 0);

    // Map speech offset s (0..totalSpeech) -> wall-clock audio timestamp
    function speechOffsetToTime(offset) {
      let rem = Math.max(0, Math.min(totalSpeech, offset));
      for (const iv of speech) {
        const len = iv.end - iv.start;
        if (rem <= len) return iv.start + rem;
        rem -= len;
      }
      return speech[speech.length - 1].end;
    }

    const rawText = fs.readFileSync(txtPath, 'utf-8');
    const lines = rawText.split('\n').filter(l => l.trim() && !l.startsWith('#') && !l.startsWith('<u>'));
    if (!lines.length) return { ok: false, error: 'Transcript has no dialogue lines' };

    let lastSpeaker = 'വ്യക്തി 1';
    const items = lines.map(l => {
      const t = l.trim();
      const bm = /^\*\*(.+?):\*\*\s*(.*)$/.exec(t);
      let speaker = lastSpeaker;
      let text = t;
      if (bm) { speaker = bm[1].trim(); text = bm[2].trim(); lastSpeaker = speaker; }
      return { speaker, text, weight: Math.max(8, text.length) };
    });

    const totalWeight = items.reduce((a, b) => a + b.weight, 0);
    let cumW = 0;
    const segments = items.map((it) => {
      const rawStart = speechOffsetToTime((cumW / totalWeight) * totalSpeech);
      cumW += it.weight;
      const rawEnd = speechOffsetToTime((cumW / totalWeight) * totalSpeech);

      // Snap start to nearby speech-block start (natural pause) within 1.0s
      let snappedStart = rawStart;
      for (const iv of speech) {
        if (Math.abs(iv.start - rawStart) <= 1.0) {
          snappedStart = iv.start;
          break;
        }
      }
      return {
        start: Math.round(snappedStart * 100) / 100,
        end: Math.round(Math.max(snappedStart + 0.5, rawEnd) * 100) / 100,
        speaker: it.speaker,
        text: it.text,
      };
    });

    // Ensure monotonic non-decreasing starts
    for (let i = 1; i < segments.length; i++) {
      if (segments[i].start < segments[i - 1].start) {
        segments[i].start = segments[i - 1].start + 0.2;
      }
      if (segments[i - 1].end < segments[i].start) {
        segments[i - 1].end = segments[i].start;
      }
    }

    const segPath = txtPath.replace(/\.txt$/i, '_segments.json');
    fs.writeFileSync(segPath, JSON.stringify(segments, null, 2), 'utf-8');
    try { fs.unlinkSync(`${txtPath}.syncstale`); } catch {}
    return { ok: true, segments };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('cross-validate', async (_e, { audioPath, enhancedAudioPath, liveDraftText, offlineAsrText, glossaryTerms, title }) => {
  try {
    let targetAudio = enhancedAudioPath;
    if (!targetAudio || !fs.existsSync(targetAudio)) {
      if (!audioPath || !fs.existsSync(audioPath)) {
        return { ok: false, error: 'Audio file not found for cross-validation' };
      }
      const ffmpeg = getFfmpegPath();
      const safeTitle = (title || path.basename(audioPath, path.extname(audioPath))).replace(/[\\/:*?"<>|]/g, '_');
      targetAudio = path.join(os.tmpdir(), `air_enhanced_${safeTitle}_16k.wav`);
      if (fs.existsSync(ffmpeg) && !fs.existsSync(targetAudio)) {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('transcribe-progress', { title: title || '', status: 'Denoising audio for Gemini…' });
        }
        await new Promise((resolve, reject) => {
          execFile(ffmpeg, ['-y', '-i', audioPath,
            '-af', 'afftdn,loudnorm=I=-16:TP=-1.5:LRA=11,highpass=f=90',
            '-ar', '16000', '-ac', '1', '-sample_fmt', 's16', targetAudio],
            { timeout: 600000 }, (err) => err ? reject(err) : resolve());
        });
      } else if (!fs.existsSync(targetAudio)) {
        targetAudio = audioPath;
      }
    }
    const settings = loadSettings();
    const result = await crossValidate(targetAudio, liveDraftText, offlineAsrText, glossaryTerms, (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('transcribe-progress', { title: title || '', status });
      }
    }, settings.geminiApiKey);
    return { ok: true, ...result };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('get-glossary', async () => {
  try {
    const res = await cloudRequest('/glossary');
    return JSON.parse(res.body.toString('utf-8')).terms || [];
  } catch { return []; }
});

ipcMain.handle('add-glossary-term', async (_e, term) => {
  try {
    await cloudRequest('/glossary', { method: 'POST', body: JSON.stringify({ terms: [term] }),
      headers: { 'Content-Type': 'application/json' } });
    return { ok: true };
  } catch (err) { return { ok: false, error: String(err) }; }
});

ipcMain.handle('get-waveform-data', async (_e, audioPath) => {
  try {
    if (!audioPath || !fs.existsSync(audioPath)) return [];
    const st = fs.statSync(audioPath);
    const cacheKey = require('crypto').createHash('md5').update(`${audioPath}|${st.size}|${st.mtimeMs}`).digest('hex');
    const cacheFile = path.join(os.tmpdir(), `air_wave_${cacheKey}.json`);
    if (fs.existsSync(cacheFile)) {
      return JSON.parse(fs.readFileSync(cacheFile, 'utf-8'));
    }

    const ffmpeg = getFfmpegPath();
    if (!fs.existsSync(ffmpeg)) return [];

    // Decode any audio format (.m4a, .mp3, .wav, .ogg) to 8kHz mono s16le PCM on stdout
    const pcm = await new Promise((resolve, reject) => {
      const { spawn } = require('child_process');
      const proc = spawn(ffmpeg, ['-v', 'quiet', '-i', audioPath, '-ar', '8000', '-ac', '1', '-f', 's16le', 'pipe:1']);
      const chunks = [];
      proc.stdout.on('data', c => chunks.push(c));
      proc.on('error', reject);
      proc.on('close', (code) => {
        if (code === 0 || chunks.length) resolve(Buffer.concat(chunks));
        else reject(new Error('ffmpeg waveform failed'));
      });
    });

    const numSamples = Math.floor(pcm.length / 2);
    if (!numSamples) return [];
    const points = 240;
    const samplesPerPoint = Math.max(1, Math.floor(numSamples / points));
    const waveform = new Array(points);
    for (let i = 0; i < points; i++) {
      let max = 0;
      for (let j = 0; j < samplesPerPoint; j++) {
        const idx = i * samplesPerPoint + j;
        if (idx < numSamples) {
          const val = Math.abs(pcm.readInt16LE(idx * 2));
          if (val > max) max = val;
        }
      }
      waveform[i] = max;
    }
    try { fs.writeFileSync(cacheFile, JSON.stringify(waveform)); } catch {}
    return waveform;
  } catch { return []; }
});

// ---------- DOCX / PDF writers ----------
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function parseInlineRunsNode(text) {
  const runs = [];
  let b = false, i = false, u = false, buf = '';
  const flush = () => { if (buf) { runs.push({ text: buf, b, i, u }); buf = ''; } };
  const s = String(text || '');
  for (let k = 0; k < s.length; k++) {
    if (s.startsWith('***', k)) { flush(); b = !b; i = !i; k += 2; continue; }
    if (s.startsWith('**', k)) { flush(); b = !b; k += 1; continue; }
    if (s[k] === '*' && (i || s.indexOf('*', k + 1) > k)) { flush(); i = !i; continue; }
    if (s.startsWith('<u>', k)) { flush(); u = true; k += 2; continue; }
    if (s.startsWith('</u>', k)) { flush(); u = false; k += 3; continue; }
    buf += s[k];
  }
  flush();
  return runs;
}

function inlineMarkdownToHtml(text) {
  return parseInlineRunsNode(text).map(r => {
    let h = esc(r.text);
    if (r.b) h = `<strong>${h}</strong>`;
    if (r.i) h = `<em>${h}</em>`;
    if (r.u) h = `<u>${h}</u>`;
    return h;
  }).join('');
}

function writeDocx(title, text, outPath) {
  const AdmZip = require('adm-zip');
  const rFonts = `<w:rFonts w:ascii="Nirmala UI" w:hAnsi="Nirmala UI" w:cs="Nirmala UI"/>`;
  const langXml = `<w:lang w:val="en-US" w:bidi="ml-IN"/>`;
  const bodyRpr = `<w:rPr>${rFonts}<w:sz w:val="23"/><w:szCs w:val="23"/>${langXml}</w:rPr>`;
  const pSpacing = `<w:spacing w:after="140" w:line="360" w:lineRule="auto"/>`;

  const runsXml = (str) => parseInlineRunsNode(str).map(r => {
    const bTag = r.b ? '<w:b/><w:bCs/>' : '';
    const iTag = r.i ? '<w:i/><w:iCs/>' : '';
    const uTag = r.u ? '<w:u w:val="single"/>' : '';
    return `<w:r><w:rPr>${rFonts}${bTag}${iTag}${uTag}<w:sz w:val="23"/><w:szCs w:val="23"/>${langXml}</w:rPr><w:t xml:space="preserve">${esc(r.text)}</w:t></w:r>`;
  }).join('');

  const paragraphs = [];
  paragraphs.push(`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="180"/></w:pPr><w:r><w:rPr>${rFonts}<w:color w:val="666666"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr><w:t>AUDIO TRANSCRIPT</w:t></w:r></w:p>`);
  paragraphs.push(`<w:p><w:pPr><w:spacing w:after="160"/></w:pPr><w:r><w:rPr>${rFonts}<w:b/><w:sz w:val="34"/><w:szCs w:val="34"/>${langXml}</w:rPr><w:t xml:space="preserve">${esc(title)}</w:t></w:r></w:p>`);

  const lines = String(text).split('\n');
  let afterHeading = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line === '---' || line === '<!-- pagebreak -->') {
      paragraphs.push(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`);
      continue;
    }
    if (line.startsWith('# ') || line.startsWith('## ')) {
      const h = line.replace(/^#{1,2}\s+/, '').trim();
      paragraphs.push(`<w:p><w:pPr><w:spacing w:before="120" w:after="120"/></w:pPr><w:r><w:rPr>${rFonts}<w:b/><w:sz w:val="28"/><w:szCs w:val="28"/>${langXml}</w:rPr><w:t xml:space="preserve">${esc(h)}</w:t></w:r></w:p>`);
      afterHeading = true;
      continue;
    }
    if (line.startsWith('> ')) {
      const q = line.slice(2).trim();
      paragraphs.push(`<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="160"/></w:pPr><w:r><w:rPr>${rFonts}<w:i/><w:color w:val="444444"/><w:sz w:val="21"/><w:szCs w:val="21"/>${langXml}</w:rPr><w:t xml:space="preserve">${esc(q)}</w:t></w:r></w:p>`);
      afterHeading = false;
      continue;
    }
    if (afterHeading && line.startsWith('<u>') && line.endsWith('</u>') && line.indexOf('</u>', 3) === line.length - 4) {
      const sub = line.slice(3, -4).trim();
      paragraphs.push(`<w:p><w:pPr><w:spacing w:after="160"/></w:pPr><w:r><w:rPr>${rFonts}<w:i/><w:color w:val="444444"/><w:sz w:val="22"/><w:szCs w:val="22"/>${langXml}</w:rPr><w:t xml:space="preserve">${esc(sub)}</w:t></w:r></w:p>`);
      afterHeading = false;
      continue;
    }
    afterHeading = false;
    let jc = '';
    let contentLine = line;
    const alM = /^\[align:(left|center|right|justify)\]\s*(.*)$/i.exec(line);
    if (alM) {
      const al = alM[1].toLowerCase();
      jc = `<w:jc w:val="${al === 'justify' ? 'both' : al}"/>`;
      contentLine = alM[2];
    }
    const bold = /^\*\*(.+?):\*\*\s*(.*)$/.exec(contentLine);
    if (bold) {
      paragraphs.push(`<w:p><w:pPr>${pSpacing}${jc}</w:pPr><w:r><w:rPr>${rFonts}<w:b/><w:sz w:val="23"/><w:szCs w:val="23"/>${langXml}</w:rPr><w:t xml:space="preserve">${esc(bold[1])}: </w:t></w:r>${runsXml(bold[2])}</w:p>`);
    } else {
      paragraphs.push(`<w:p><w:pPr>${pSpacing}${jc}</w:pPr>${runsXml(contentLine)}</w:p>`);
    }
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr>${rFonts}<w:sz w:val="23"/><w:szCs w:val="23"/>${langXml}</w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr>${pSpacing}</w:pPr></w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr>${pSpacing}</w:pPr>
    <w:rPr>${rFonts}<w:sz w:val="23"/><w:szCs w:val="23"/>${langXml}</w:rPr>
  </w:style>
</w:styles>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  const zip = new AdmZip();
  zip.addFile('[Content_Types].xml', Buffer.from(contentTypes, 'utf-8'));
  zip.addFile('_rels/.rels', Buffer.from(rels, 'utf-8'));
  zip.addFile('word/_rels/document.xml.rels', Buffer.from(docRels, 'utf-8'));
  zip.addFile('word/styles.xml', Buffer.from(stylesXml, 'utf-8'));
  zip.addFile('word/document.xml', Buffer.from(documentXml, 'utf-8'));
  zip.writeZip(outPath);
}

async function writePdf(title, text, outPath, pageSize = 'A4') {
  const html = buildPrintHtml(title, text, pageSize);
  const tmpHtml = path.join(os.tmpdir(), `air_${Date.now()}.html`);
  fs.writeFileSync(tmpHtml, html, 'utf-8');
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ];
  const browser = candidates.find(p => fs.existsSync(p));
  if (!browser) throw new Error('No Edge/Chrome found');
  return new Promise((resolve, reject) => {
    execFile(browser, ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${outPath}`, tmpHtml],
      { timeout: 60000 }, (err) => {
        fs.unlinkSync(tmpHtml);
        if (err) reject(err);
        else if (fs.existsSync(outPath)) resolve();
        else reject(new Error('PDF not produced'));
      });
  });
}

function buildPrintHtml(title, text, pageSize = 'A4') {
  const pageRule = pageSize === 'A5'
    ? '@page { size: 148mm 210mm; margin: 16mm 14mm; }'
    : '@page { size: A4 portrait; margin: 22mm 18mm; }';
  let afterHeading = false;
  const body = String(text).split('\n').map(raw => {
    const line = raw.trim();
    if (!line) return '';
    if (line === '---' || line === '<!-- pagebreak -->') return '<div style="page-break-after:always;break-after:page;"></div>';
    if (line.startsWith('# ') || line.startsWith('## ')) {
      afterHeading = true;
      return `<h2>${inlineMarkdownToHtml(line.replace(/^#{1,2}\s+/, '').trim())}</h2>`;
    }
    if (line.startsWith('> ')) {
      afterHeading = false;
      return `<p class="sub">${inlineMarkdownToHtml(line.slice(2).trim())}</p>`;
    }
    if (afterHeading && line.startsWith('<u>') && line.endsWith('</u>') && line.indexOf('</u>', 3) === line.length - 4) {
      afterHeading = false;
      return `<p class="sub">${esc(line.slice(3, -4).trim())}</p>`;
    }
    afterHeading = false;
    let alStyle = '';
    let contentLine = line;
    const alM = /^\[align:(left|center|right|justify)\]\s*(.*)$/i.exec(line);
    if (alM) {
      const al = alM[1].toLowerCase();
      alStyle = ` style="text-align:${al};${(al === 'center' || al === 'right') ? 'text-indent:0;' : ''}"`;
      contentLine = alM[2];
    }
    const bold = /^\*\*(.+?):\*\*\s*(.*)$/.exec(contentLine);
    if (bold) return `<p${alStyle}><span class="speaker">${esc(bold[1])}:</span> ${inlineMarkdownToHtml(bold[2])}</p>`;
    return `<p${alStyle}>${inlineMarkdownToHtml(contentLine)}</p>`;
  }).join('\n');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${pageRule}
body { font-family: 'Nirmala UI','Noto Sans Malayalam','Manjari',sans-serif; font-size: ${pageSize === 'A5' ? '10.5pt' : '11pt'}; line-height: 1.65; color:#111; }
h1 { font-size: 16pt; margin-bottom: 6px; } h2 { font-size: 13pt; margin-top: 14px; }
.sub { color: #555; font-style: italic; margin-top: 0; text-align: center; }
.speaker { font-weight:700; }
p { margin: 8px 0; text-align: justify; }
</style></head><body><h1>${esc(title)}</h1>${body}</body></html>`;
}
