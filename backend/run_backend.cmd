@echo off
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo [INFO] Virtual environment not found. Creating it now...
    python -m venv .venv
    echo [INFO] Installing dependencies...
    call .venv\Scripts\activate.bat
    pip install -r requirements.txt email-validator
)

:: Just in case it's an existing venv missing email-validator
call .venv\Scripts\python.exe -m pip install email-validator --quiet

call .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
