@echo off
setlocal EnableExtensions EnableDelayedExpansion

cd /d "%~dp0"

if not exist ".env" (
  echo [ERROR] .env file not found in %CD%
  exit /b 1
)

for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
  if not "%%A"=="" (
    set "%%A=%%B"
  )
)

if "%LIVE_COACH_SERVER_EXE%"=="" (
  echo [ERROR] LIVE_COACH_SERVER_EXE is not set in .env
  exit /b 1
)

if "%LIVE_COACH_MODEL_PATH%"=="" (
  echo [ERROR] LIVE_COACH_MODEL_PATH is not set in .env
  exit /b 1
)

if "%LIVE_COACH_LLM_MODEL%"=="" (
  set "LIVE_COACH_LLM_MODEL=phi-3-mini-4k-instruct"
)

if "%LIVE_COACH_LLM_CTX_SIZE%"=="" (
  set "LIVE_COACH_LLM_CTX_SIZE=4096"
)

if "%LIVE_COACH_LLM_GPU_LAYERS%"=="" (
  set "LIVE_COACH_LLM_GPU_LAYERS=99"
)

if not exist "%LIVE_COACH_SERVER_EXE%" (
  echo [ERROR] llama-server executable not found:
  echo         %LIVE_COACH_SERVER_EXE%
  exit /b 1
)

if not exist "%LIVE_COACH_MODEL_PATH%" (
  echo [ERROR] GGUF model not found:
  echo         %LIVE_COACH_MODEL_PATH%
  exit /b 1
)

echo Starting local AI server...
echo Model : %LIVE_COACH_MODEL_PATH%
echo Alias : %LIVE_COACH_LLM_MODEL%
echo URL   : http://127.0.0.1:8091/v1
echo.

"%LIVE_COACH_SERVER_EXE%" ^
  -m "%LIVE_COACH_MODEL_PATH%" ^
  --host 127.0.0.1 ^
  --port 8091 ^
  -c %LIVE_COACH_LLM_CTX_SIZE% ^
  -ngl %LIVE_COACH_LLM_GPU_LAYERS% ^
  --alias %LIVE_COACH_LLM_MODEL%

endlocal
