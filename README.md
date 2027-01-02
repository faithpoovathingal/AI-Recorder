<div align="center">
  <img src="docs/assets/banner.png" alt="AI Recorder - Record. Transcribe. Publish." width="100%" />
</div>

<br/>

> [!IMPORTANT]
> Please leave a ⭐ if you like this project!

<br/>

**AI Recorder** is a global cross-platform interview recording, **20-language AI transcription**, smart phonetic keyboard, and **3D Book Studio** suite built for **Android**, **Windows**, **macOS**, and the **Web**. Record interviews on your phone, transcribe in 20 languages with multi-key Gemini failover, edit with dynamic phonetic keyboards (`Hinglish`, `Tenglish`, `Kanglish`, `Tanglish`, `Manglish`, `Pinyin`, `Romaji`, `Arabizi`) or live voice dictation, rewrite with zero-omission **AI Rewrite** (with permanent **Revert to Original**), sync across devices, and typeset print-ready books in 3D Book View.

![Android](https://img.shields.io/badge/Android-minSdk%2026-3DDC84?logo=android&logoColor=white)
![Windows](https://img.shields.io/badge/Windows-Setup%20.exe-0078D6?logo=windows&logoColor=white)
![macOS](https://img.shields.io/badge/macOS-Universal%20.dmg%20%2F%20.pkg-000000?logo=apple&logoColor=white)
![Web App](https://img.shields.io/badge/Web%20%2F%20iPhone-PWA-7170ff)
![Version](https://img.shields.io/badge/version-1.1.9-8B5CF6)
![License: MIT](https://img.shields.io/badge/License-MIT-34D399.svg)
![BYO Keys](https://img.shields.io/badge/API%20Keys-User%20Configured-34D399)

<p align="center">
  <a href="https://faithpoovathingal.github.io/AI-Recorder/"><strong>🌐 Website</strong></a> ·
  <a href="https://faithpoovathingal.github.io/AI-Recorder/app/"><strong>📱 Launch Web App (iPhone / Browser)</strong></a> ·
  <a href="https://faithpoovathingal.github.io/AI-Recorder/blog/"><strong>📖 Full Guide</strong></a> ·
  <a href="https://github.com/faithpoovathingal/AI-Recorder/releases/latest"><strong>⬇️ Downloads</strong></a>
</p>

---

## Live Demos

| Android App (Preview, Editor &amp; YouTube History) | Desktop Companion (Studio, Book View &amp; Designer) |
| :---: | :---: |
| <img src="docs/assets/android-demo.gif" alt="Android Demo" width="230" /> | <img src="docs/assets/desktop-demo.gif" alt="Desktop Demo" width="560" /> |

---

## Mobile Experience (`android/`)

<div align="center">
  <img src="docs/assets/phones-showcase.png" alt="AI Recorder Android 3D Floating Showcase" width="100%" />
</div>

<br/>

- **Interview Recorder** — High-clarity recording with auto-pause on incoming calls, distance/room mode, and instant library storage.
- **Multi-Key Gemini Transcription** — Add multiple Gemini API keys in Settings; automatically rotates and fails over when a key reaches quota limits.
- **Preview &amp; Editor Modes** — Switch seamlessly between **Preview Mode** (audio player with speed control, segments, real-time audio-synced highlighting, tap-to-seek) and **Editor Mode** (maximized distraction-free editor).
- **20 Global Languages &amp; Phonetic Keyboards** — Switch Region &amp; Language from the top bar pill. Phonetic typing (`Hinglish`, `Tenglish`, `Kanglish`, `Tanglish`, `Manglish`, `Pinyin`, `Romaji`, `Arabizi`, etc.) is ON by default with live microphone dictation in your chosen language.
- **AI Rewrite (Zero-Omission) &amp; Revert to Original** — Gradient-highlighted USP button rewrites selected lines — or the entire transcript after confirmation, preserving every detail — with `Ctrl/⌘+Z` Undo and a permanent **More → Revert to Original** backup, plus document merging to combine multiple transcripts into one chapter.
- **YouTube Transcriber &amp; History** — Extract and transcribe YouTube links; keeps audio and transcripts permanently for PDF, DOCX, or Plain Text sharing anytime.
- **Share-to-Import** — Share audio directly from your phone's Files app or default voice recorder into **Import to AI Recorder** to transcribe or split.
- **Audio Toolkit** — On-device vocal/instrumental separation (ONNX / DTTNet), audio splitting, and range trimming.

### Mobile Feature Screens

| Home &amp; Cloud Recents | Interview Recorder | Preview (Audio Sync) |
| :---: | :---: | :---: |
| <img src="docs/assets/screenshots/phone-home.png" width="220" /> | <img src="docs/assets/screenshots/phone-record.png" width="220" /> | <img src="docs/assets/screenshots/phone-preview.png" width="220" /> |
| **Editor (Manglish &amp; AI Rewrite)** | **YouTube Transcriber &amp; History** | **Settings (Multi-Key &amp; Sync)** |
| <img src="docs/assets/screenshots/phone-editor.png" width="220" /> | <img src="docs/assets/screenshots/phone-youtube.png" width="220" /> | <img src="docs/assets/screenshots/phone-settings.png" width="220" /> |

---

## Desktop Companion (`desktop/` — macOS &amp; Windows)

<div align="center">
  <img src="docs/assets/macbook-showcase.png" alt="AI Recorder Companion on macOS MacBook Pro" width="100%" />
</div>

<br/>

<div align="center">
  <img src="docs/assets/windows-showcase.png" alt="AI Recorder Companion on Windows PC - Designer Mode and Audio Sync" width="100%" />
</div>

<br/>

- **Studio Transcript Editor** — Full-text and timestamped segment editing with audio playback sync, Manglish typing, voice dictation, Find &amp; Replace, and AI Book Narrative Rewrite.
- **3D Book View &amp; Designer Mode** — Interactive two-page spread preview, book sizes (Demy 1/8, A5, Royal), custom margins &amp; spacing, inline page editing, image placement with text wrap, smart snap guides, and ML-TT / print-ready PDF &amp; DOCX export.
- **Malayalam Book OCR** — Scan printed book pages and append directly into your manuscript.
- **Bidirectional Cloud Sync** — Automatically syncs recordings and transcripts across Android, Windows PC, and macOS via your own sync server.
- **Silent Auto-Updates** — Built-in `electron-updater` checks GitHub Releases and updates silently while preserving all local settings and API keys.

---

## Privacy &amp; Bring-Your-Own Keys

- **Zero hardcoded secrets**: No Gemini API keys, server URLs, or personal tokens are stored in this repository.
- **Per-device local configuration**:
  - **Android**: Configure Gemini API keys and Cloud Sync Server in **Settings → AI Transcription** (persisted in Jetpack DataStore across updates).
  - **Desktop**: Configure keys and sync settings in **Settings** (persisted in `Documents/AI Recorder/.settings.json` across updates).

---

## 💻 Tech Stack

![Kotlin](https://img.shields.io/badge/Kotlin-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white)
![Jetpack Compose](https://img.shields.io/badge/Jetpack%20Compose-4285F4?style=for-the-badge&logo=jetpackcompose&logoColor=white)
![Material 3](https://img.shields.io/badge/Material%203-757575?style=for-the-badge&logo=materialdesign&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-47848F?style=for-the-badge&logo=electron&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![ONNX Runtime](https://img.shields.io/badge/ONNX%20Runtime-005CED?style=for-the-badge&logo=onnx&logoColor=white)
![Media3 ExoPlayer](https://img.shields.io/static/v1?style=for-the-badge&message=Media3+ExoPlayer&color=3DDC84&logo=android&logoColor=white&label=)
![LAME](https://img.shields.io/static/v1?style=for-the-badge&message=LAME+MP3&color=000000&label=)
![yt-dlp](https://img.shields.io/badge/yt--dlp-FF0000?style=for-the-badge&logo=youtube&logoColor=white)

---

## Build from Source

### Android (`android/`)
Requirements: JDK 17, Android SDK 36, NDK 28.2.x.
```bash
cd android
./gradlew assembleRelease
```

### Desktop Companion (`desktop/`)
Requirements: Node.js 20+.
```bash
cd desktop
npm install
npm start          # Run locally
npm run dist       # Build Windows NSIS .exe
npm run dist:mac   # Build macOS universal .dmg / .pkg / .zip
```

---

## Releases &amp; Auto-Updates

Download the latest **Android APK**, **Windows `.exe`**, and **macOS `.dmg` / `.pkg`** from the [**Releases**](https://github.com/faithpoovathingal/AI-Recorder/releases) page.

Pushing a version tag (`v1.1.5`, etc.) triggers [`.github/workflows/release.yml`](.github/workflows/release.yml) to build and publish all three platforms automatically.

## Contributing

Contributions, translations, bug reports, and feature requests are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md).

## License

Licensed under the [MIT License](LICENSE) © 2026 [Faith Poovathingal](https://github.com/faithpoovathingal).
