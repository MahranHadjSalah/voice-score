# Voice Mixer Professional

Desktop app for téléopérateurs — audio DSP + AI voice coaching.

## Tech Stack
- **Frontend**: React 18 + Vite
- **Desktop**: Tauri v1 (Rust)
- **Audio**: Web Audio API (UI) + CPAL (Rust, native capture)

## Features

### Offline Mode (no account needed)
- Noise gate / RNNoise suppression
- 3-band EQ
- Compressor / Limiter
- De-esser
- Background music player with auto-ducker
- Local voice recording

### Online Mode (requires admin-created account)
- Voice quality analysis (via cloud LLM API)
- Training / coaching exercises
- Progression dashboard
- Analysis history
- Real-time presence reported to admin

## App icons (Tauri bundle)

`tauri.conf.json` expects PNG + `icon.ico` + `icon.icns` under `src-tauri/icons/`.  
Those files are committed as placeholders (solid blue). To regenerate after installing Pillow:

```bash
pip install pillow
python scripts/generate_tauri_icons.py
```

For production branding, use the [Tauri icon command](https://tauri.app/v1/guides/features/icons/):

```bash
npm install
npm run tauri icon path/to/your-logo.png
```

## Development

```bash
# Install JS deps
npm install

# Run in dev mode (Tauri + React hot reload)
npm run tauri dev

# Build installer
npm run tauri build
```

## Backend
The app connects to the VoiceScore backend at `http://localhost:8000` (configurable via `VITE_API_URL`).

Auth uses the same JWT as the web téléopérateur portal (`POST /api/auth/teleoperateur/login`).
