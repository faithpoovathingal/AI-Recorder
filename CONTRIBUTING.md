# Contributing to AI Recorder

Thanks for your interest in improving **AI Recorder**! Whether you're fixing a bug, adding support for another language, improving accessibility, or polishing documentation, contributions are welcome.

## Project Structure

- `android/` — Native Android app (Kotlin, Jetpack Compose, Media3, Room, DataStore)
- `desktop/` — Windows & macOS Companion app (Electron, Book View, Designer Mode, OCR, offline ASR)
- `docs/` — Public website, blog guide, legal policies, and browser-based Web App / iPhone PWA (`docs/app/`)

## Getting Started

1. Fork this repository and clone your fork.
2. Create a feature branch (`git checkout -b fix/my-improvement`).
3. **Desktop Companion:**
   ```bash
   cd desktop
   npm install
   npm start
   ```
4. **Android App:** Open `android/` in Android Studio (or run `./gradlew assembleDebug` with `-PpublicBuild=true`).
5. **Web App (`docs/app/`):** Open via any local static server (e.g., `npx serve docs/app`).

## Security & Privacy Rules

- **Never commit** API keys, tokens, keystores, private configs (`private-seed.json`, `private-keys.properties`, `keystore.properties`), or real personal recordings/transcripts.
- Public builds must always remain clean and BYO-key.

## Submitting a Pull Request

- Keep changes focused and explain **what** changed and **why**.
- Include screenshots for UI changes (dark & light mode if applicable).
- Verify syntax/builds pass (`node -c` for JS, `./gradlew compileReleaseKotlin` for Android).
- Follow our [Code of Conduct](CODE_OF_CONDUCT.md).

Looking for an easy place to start? Check issues labeled `good first issue` or `help wanted`!
