# VoiceScore — demo video

`demo-video.mp4`: a 1920×1080, 30 FPS, H.264 recording of the **real running application**. It was driven by Playwright against the local React dev server, the FastAPI backend and PostgreSQL. Nothing in it is mocked: every screen, score, transcript and AI answer comes from the live stack.

## Files

| File | Purpose |
|---|---|
| `record-demo.mjs` | The storyboard. It drives the app scene by scene, adds captions and writes the MP4. |
| `recorder-lib.mjs` | The recording engine. It captures frames through the DevTools screencast, draws a cursor overlay that follows the real Playwright mouse, adds lower-third captions and title cards, trims waits, and encodes the result with ffmpeg. |
| `browser-setup.mjs` | Sets up Chromium at a 1920×1080 viewport. If the backend is not on port 8000, it also forwards the frontend's hard-coded `localhost:8000` API calls (HTTP and WebSocket) to it. |
| `seed_demo_data.py` | Seeds realistic demo data through the public HTTP API: 4 agents, real Whisper analyses, a KB, chats and feedback, marketplace listings, a client, a DM and tickets. |
| `generate-audio.ps1` / `audio/*.wav` | The demo "support call" recordings, spoken by the built-in Windows TTS voices. |
| `explore.mjs` | A helper that screenshots every page for each role. It was used to plan the storyboard. |

## Reproduce

Run these from the project root on Windows (Node 20+, Python 3.12, PostgreSQL, ffmpeg on PATH).

```powershell
# 1. Use an empty database. The backend creates its tables and the admin/manager accounts on startup.
# 2. Backend (example on port 8010)
cd backend; $env:DATABASE_URL="postgresql+asyncpg://postgres:<pwd>@localhost:<port>/voice_scoring"; $env:LIVE_COACH_ENABLED="false"
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
# 3. Frontend
cd frontend; npm start
# 4. Demo data + recording
backend\.venv\Scripts\python.exe demo\seed_demo_data.py demo\audio
cd demo; npm install; $env:APP_URL="http://voicescore.localhost:3003"; $env:BACKEND_PORT="8010"; node record-demo.mjs
```

Useful switches: `NO_RECORD=1` rehearses the run and saves a screenshot per step to `demo/.work`. `SCENES=intro,admin` runs only some of the scenes.

The script is idempotent. Before each run it deletes the agent and the knowledge-base document it creates, so you can record again without re-seeding.

## Editing notes

- Long backend waits are cut from the timeline: the Whisper analysis of the call, which takes 1–3 min on CPU, and the KB upload. The caption says so on screen.
- Blank page reloads are cut in the same way.
- The cursor, the captions and the title cards are presentation overlays. They do not change the app's behaviour.
