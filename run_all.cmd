@echo off
setlocal EnableExtensions

title VoiceScore Stack
cd /d "%~dp0"

echo ========================================================
echo Starting VoiceScore services
echo ========================================================
echo.

set "BACKEND_DIR=%~dp0backend"
set "FRONTEND_DIR=%~dp0frontend"
set "VOICE_MIXER_DIR=%~dp0voice-mixer"
set "OPENAI_KEY="

if not exist "%BACKEND_DIR%" (
  echo [ERROR] Backend folder not found: %BACKEND_DIR%
  exit /b 1
)

if not exist "%FRONTEND_DIR%" (
  echo [ERROR] Frontend folder not found: %FRONTEND_DIR%
  exit /b 1
)

if not exist "%VOICE_MIXER_DIR%" (
  echo [ERROR] Voice mixer folder not found: %VOICE_MIXER_DIR%
  exit /b 1
)

if exist "%BACKEND_DIR%\.env" (
  for /f "usebackq tokens=1,* delims==" %%A in ("%BACKEND_DIR%\.env") do (
    if /I "%%A"=="OPENAI_API_KEY" set "OPENAI_KEY=%%B"
  )
) else (
  echo [WARN] backend\.env was not found. Backend defaults will be used.
)

if "%OPENAI_KEY%"=="" (
  echo [WARN] OPENAI_API_KEY is empty. OpenAI chat will fall back where possible.
  echo        Add your key in backend\.env:
  echo        OPENAI_API_KEY=sk-...
  echo.
) else if /I "%OPENAI_KEY%"=="your-openai-api-key-here" (
  echo [WARN] OPENAI_API_KEY still has the placeholder value.
  echo        Replace it in backend\.env before testing OpenAI responses.
  echo.
)

echo [1/3] Starting FastAPI backend on http://127.0.0.1:8000 ...
start "VoiceScore Backend" /D "%BACKEND_DIR%" cmd /k "call run_backend.cmd"
timeout /t 3 /nobreak >nul

echo [2/3] Starting React frontend on http://localhost:3000 ...
start "VoiceScore Frontend" /D "%FRONTEND_DIR%" cmd /k "call npm.cmd start"

echo [3/3] Starting Voice Mixer Tauri app ...
start "Voice Mixer Tauri" /D "%VOICE_MIXER_DIR%" cmd /k "call npm.cmd run tauri:dev"

echo.
echo Services are starting.
echo Backend:  http://127.0.0.1:8000
echo Frontend: http://localhost:3000
echo Voice Mixer: Tauri desktop app
echo.
echo Local llama/Phi is no longer started by this script.
echo The app now uses OPENAI_API_KEY from backend\.env.
echo.

timeout /t 5 /nobreak >nul
start http://localhost:3000

endlocal
