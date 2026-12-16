<div align="center">
  <img src="desktop/build/icon.png" alt="AI Recorder" width="96" />
  <h1>AI Recorder</h1>
  <p><strong>Smart Interview Recorder, Malayalam Transcriber &amp; Book Studio</strong></p>
  <p>Android App · Windows PC Companion · macOS Companion</p>
</div>

<br/>

> [!IMPORTANT]
> Please leave a ⭐ if you like this project!

<br/>

**AI Recorder** is a complete recording, transcription, and book-editing suite built for **Android**, **Windows**, and **macOS**. Record interviews on your phone, transcribe long Malayalam & English audio with automatic multi-key Gemini failover, edit with a phonetic Manglish keyboard or voice typing, sync seamlessly across devices, and typeset print-ready books in 3D Book View.

![Android](https://img.shields.io/badge/Android-minSdk%2026-3DDC84?logo=android&logoColor=white)
![Windows](https://img.shields.io/badge/Windows-Setup%20.exe-0078D6?logo=windows&logoColor=white)
![macOS](https://img.shields.io/badge/macOS-Universal%20.dmg%20%2F%20.pkg-000000?logo=apple&logoColor=white)
![Version](https://img.shields.io/badge/version-1.1.5-8B5CF6)
![BYO Keys](https://img.shields.io/badge/API%20Keys-User%20Configured-34D399)

---

## Demo

<div align="center">
  <img src="docs/assets/android-demo.gif" alt="AI Recorder Android Demo" width="280" />
</div>

---

## Features

### Android App (`android/`)
- **Interview Recorder** — High-clarity audio recording with auto-pause on incoming calls and instant library storage.
- **Multi-Key Gemini Transcription** — Add multiple Gemini API keys in Settings; automatically fails over when a key hits quota limits.
- **Preview & Editor Modes** — Switch between **Preview Mode** (audio player with speed control, timestamped segments, real-time audio-synced highlighting, tap-to-seek) and **Editor Mode** (maximized distraction-free editor).
- **Manglish Keyboard & Voice Typing** — Phonetic Manglish-to-Malayalam suggestion bar (enabled by default) plus live Malayalam microphone dictation at the cursor.
- **AI Rewrite & Merge** — Select any sentence or paragraph to rewrite into flowing first-person book narrative with 1-tap Undo, or merge multiple transcripts into one chapter.
- **YouTube Transcriber & History** — Extract and transcribe YouTube audio; keeps audio and transcripts permanently for PDF, DOCX, or Plain Text export anytime.
- **Share-to-Import** — Share audio directly from your phone's Files app or default voice recorder into **Import to AI Recorder** to transcribe or split.
- **Audio Toolkit** — On-device vocal/instrumental separation (ONNX / DTTNet), audio splitting, and range trimming.
- **Automatic Updates** — Checks GitHub Releases and downloads new APKs in-app.

### Desktop Companion (`desktop/` — Windows & macOS)
- **Studio Transcript Editor** — Full-text and timestamped segment editing with audio waveform sync, Manglish typing, voice dictation, and AI Rewrite.
- **3D Book View & Designer Mode** — Interactive two-page spread preview, custom page sizes (Demy 1/8, A5, etc.), margins, inline editing, image placement with text wrap, smart snap guides, and ML-TT / print-ready PDF & DOCX export.
- **Malayalam Book OCR** — Scan book pages and append directly into your manuscript.
- **Bidirectional Cloud Sync** — Automatically syncs recordings and transcripts between phone, Windows PC, and Mac via your own sync server.
- **Silent Auto-Updates** — Built-in `electron-updater` checks GitHub Releases and updates seamlessly while preserving your local settings.

---

## Screens

| Home | Record Interview | Transcript Preview |
| :---: | :---: | :---: |
| <img src="docs/assets/screenshots/android-home.png" width="230" /> | <img src="docs/assets/screenshots/android-record.png" width="230" /> | <img src="docs/assets/screenshots/android-preview.png" width="230" /> |
| **Transcript Editor (Manglish & AI Rewrite)** | **YouTube Transcriber & History** | **Settings (Multi-Key & Cloud Sync)** |
| <img src="docs/assets/screenshots/android-editor.png" width="230" /> | <img src="docs/assets/screenshots/android-youtube.png" width="230" /> | <img src="docs/assets/screenshots/android-settings.png" width="230" /> |

---

## Privacy & Bring-Your-Own Keys

- **Zero hardcoded secrets**: No Gemini API keys, server URLs, or personal tokens are stored in this repository.
- **Local per-device configuration**:
  - **Android**: Configure Gemini API keys and Cloud Sync Server in **Settings → AI Transcription** (stored locally in Jetpack DataStore).
  - **Desktop**: Configure keys and sync settings in the **Settings** modal (stored locally in `Documents/AI Recorder/.settings.json` and preserved across updates).

---

## 💻 Tech Stack

![Kotlin](https://img.shields.io/badge/Kotlin-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white)
![Jetpack Compose](https://img.shields.io/badge/Jetpack%20Compose-4285F4?style=for-the-badge&logo=jetpackcompose&logoColor=white)
![Material 3](https://img.shields.io/badge/Material%203-757575?style=for-the-badge&logo=materialdesign&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-47848F?style=for-the-badge&logo=electron&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![ONNX Runtime](https://img.shields.io/badge/ONNX%20Runtime-005CED?style=for-the-badge&logo=onnx&logoColor=white)
![Media3 ExoPlayer](https://img.shields.io/static/v1?style=for-the-badge&message=Media3+ExoPlayer&color=3DDC84&logo=android&logoColor=white&label=)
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

## Releases & Auto-Updates

Download the latest **Android APK**, **Windows `.exe`**, and **macOS `.dmg` / `.pkg`** from the [**Releases**](https://github.com/faithpoovathingal/AI-Recorder/releases) page.

Pushing a version tag (`v1.1.5`, etc.) triggers [`.github/workflows/release.yml`](.github/workflows/release.yml) to build and publish all three platforms automatically.

## License

All rights reserved.
