const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('air', {
  dirs: () => ipcRenderer.invoke('dirs'),
  listLocal: () => ipcRenderer.invoke('list-local'),
  readText: (p) => ipcRenderer.invoke('read-text', p),
  writeText: (p, text) => ipcRenderer.invoke('write-text', p, text),
  transcribeAudio: (p, title) => ipcRenderer.invoke('transcribe-audio', p, title),
  transcribeAudioOffline: (p, title) => ipcRenderer.invoke('transcribe-audio-offline', p, title),
  analyzeAudioQuality: (p) => ipcRenderer.invoke('analyze-audio-quality', p),
  exportDocxPdf: (payload) => ipcRenderer.invoke('export-docx-pdf', payload),
  exportDtp: (payload) => ipcRenderer.invoke('export-dtp', payload),
  exportBookPdf: (payload) => ipcRenderer.invoke('export-book-pdf', payload),
  pickBookImage: () => ipcRenderer.invoke('pick-book-image'),
  saveBookAsset: (payload) => ipcRenderer.invoke('save-book-asset', payload),
  loadBookDesign: (srcPath) => ipcRenderer.invoke('load-book-design', srcPath),
  saveBookDesign: (srcPath, design) => ipcRenderer.invoke('save-book-design', srcPath, design),
  importFile: () => ipcRenderer.invoke('import-file'),
  ocrAppend: () => ipcRenderer.invoke('ocr-append'),
  cleanTranscript: (payload) => ipcRenderer.invoke('clean-transcript', payload),
  rewriteForBook: (payload) => ipcRenderer.invoke('rewrite-for-book', payload),
  checkSyncStatus: (txtPath) => ipcRenderer.invoke('check-sync-status', txtPath),
  saveSnapshot: (filePath, text) => ipcRenderer.invoke('save-snapshot', filePath, text),
  getOriginalSnapshot: (filePath) => ipcRenderer.invoke('get-original-snapshot', filePath),
  listSnapshots: (filePath) => ipcRenderer.invoke('list-snapshots', filePath),
  restoreSnapshot: (snapPath) => ipcRenderer.invoke('restore-snapshot', snapPath),
  mergeTranscripts: (payload) => ipcRenderer.invoke('merge-transcripts', payload),
  revealFile: (p) => ipcRenderer.invoke('reveal-file', p),
  saveRecordedAudio: (payload) => ipcRenderer.invoke('save-recorded-audio', payload),
  deleteFile: (p) => ipcRenderer.invoke('delete-file', p),
  renameFile: (p, newName) => ipcRenderer.invoke('rename-file', p, newName),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  saveAs: (o) => ipcRenderer.invoke('save-as', o),
  cloudStatusNow: () => ipcRenderer.invoke('cloud-status-now'),
  getLocalIp: () => ipcRenderer.invoke('get-local-ip'),
  pushEdit: (title, text) => ipcRenderer.invoke('push-edit', { title, text }),
  openProofread: (data) => ipcRenderer.invoke('open-proofread', data),

  // Proofread & Studio
  crossValidate: (o) => ipcRenderer.invoke('cross-validate', o),
  manglishSuggest: (word) => ipcRenderer.invoke('manglish-suggest', word),
  dictateAudio: (o) => ipcRenderer.invoke('dictate-audio', o),
  getGlossary: () => ipcRenderer.invoke('get-glossary'),
  addGlossaryTerm: (term) => ipcRenderer.invoke('add-glossary-term', term),
  getWaveformData: (p) => ipcRenderer.invoke('get-waveform-data', p),
  alignTranscript: (audioPath, txtPath) => ipcRenderer.invoke('align-transcript', audioPath, txtPath),
  saveSegments: (p, segments) => ipcRenderer.invoke('save-segments', p, segments),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (s) => ipcRenderer.invoke('save-settings', s),
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),
  checkUpdatesNow: () => ipcRenderer.invoke('check-updates-now'),

  // Dual-monitor studio
  dualGetStatus: () => ipcRenderer.invoke('dual-get-status'),
  dualToggle: (opts) => ipcRenderer.invoke('dual-toggle', opts),
  dualSwap: () => ipcRenderer.invoke('dual-swap'),
  dualSend: (msg) => ipcRenderer.invoke('dual-send', msg),

  // events
  onDualStatus: (cb) => ipcRenderer.on('dual-status', cb),
  onDualMessage: (cb) => ipcRenderer.on('dual-message', cb),
  onInboxUpdated: (cb) => ipcRenderer.on('inbox-updated', cb),
  onSyncError: (cb) => ipcRenderer.on('sync-error', cb),
  onCloudFileSynced: (cb) => ipcRenderer.on('cloud-file-synced', cb),
  onCloudStatus: (cb) => ipcRenderer.on('cloud-status', cb),
  onToast: (cb) => ipcRenderer.on('toast', cb),
  onTranscribeProgress: (cb) => {
    ipcRenderer.removeAllListeners('transcribe-progress');
    ipcRenderer.on('transcribe-progress', cb);
  },
  onOcrProgress: (cb) => {
    ipcRenderer.removeAllListeners('ocr-progress');
    ipcRenderer.on('ocr-progress', cb);
  },
  onProofreadSession: (cb) => ipcRenderer.on('proofread-session', cb),
});
