# AI Recorder Suite

Unified repository for **AI Recorder** (Android) and **AI Recorder Companion** (Windows PC & macOS):

- `desktop/` — Electron desktop companion app (Malayalam transcription, studio editor, 3D Book View & DTP Designer Mode, Print-Ready PDF, silent auto-updater).
- `android/` — Android app (`com.faithpoovathingal.airecorder`) with cloud sync and automatic GitHub release updates.

## Releases & Auto-Updates
Pushing a version tag (`v1.1.3`, `v1.1.4`, ...) triggers `.github/workflows/release.yml` to build and publish:
- **Windows PC**: `AIRecorderCompanion-Setup-<version>.exe` + `latest.yml` (silent auto-update via `electron-updater`)
- **macOS (unsigned)**: `AIRecorderCompanion-<version>-mac.dmg`, `.pkg`, and `.zip` + `latest-mac.yml`
- **Android**: `AIRecorder-<version>.apk` (auto-checked & downloaded via `AppUpdate.kt`)
