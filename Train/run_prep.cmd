@echo off
setlocal EnableDelayedExpansion

REM ─────────────────────────────────────────────────────────────────
REM  VoiceScore — Training-data prep pipeline
REM  Runs each step one at a time. After each step, you press a key
REM  to continue (or Ctrl+C to stop and inspect the audit files).
REM ─────────────────────────────────────────────────────────────────

cd /d "%~dp0"

set "PY=python"
where %PY% >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Python is not on PATH. Install Python 3.x or fix PATH.
    exit /b 1
)

echo.
echo ============================================================
echo   VoiceScore Training-Data Prep Pipeline
echo   Working dir: %CD%
echo ============================================================
echo.

REM ─────────────────────────────────────────────────────────────────
REM  STEP 1 — Freeze raw dataset + validate
REM ─────────────────────────────────────────────────────────────────
echo.
echo [STEP 1/4] Freeze and validate the dataset
echo ------------------------------------------------------------
%PY% scripts\freeze_dataset.py
if errorlevel 1 goto :step_failed
echo.
%PY% scripts\validate_dataset.py
if errorlevel 1 goto :step_failed
echo.
echo Step 1 done. Audit files in: audit\freeze_notes.txt, audit\validation_summary.json, audit\schema_report.json
echo.
pause

REM ─────────────────────────────────────────────────────────────────
REM  STEP 2 — Normalize and split
REM ─────────────────────────────────────────────────────────────────
echo.
echo [STEP 2/4] Normalize and split
echo ------------------------------------------------------------
%PY% scripts\split_dataset.py
if errorlevel 1 goto :step_failed
echo.
%PY% scripts\normalize_dataset.py
if errorlevel 1 goto :step_failed
echo.
echo Step 2 done. Outputs in: Data\splits\ and audit\split_summary.json + audit\normalization_report.json
echo.
pause

REM ─────────────────────────────────────────────────────────────────
REM  STEP 3 — Define the target output schema
REM ─────────────────────────────────────────────────────────────────
echo.
echo [STEP 3/4] Define the target output schema
echo ------------------------------------------------------------
%PY% scripts\define_schema.py
if errorlevel 1 goto :step_failed
echo.
echo Step 3 done. Schema saved to: schema\target_output_schema.json
echo.
pause

REM ─────────────────────────────────────────────────────────────────
REM  STEP 4 — Build final training file version
REM ─────────────────────────────────────────────────────────────────
echo.
echo [STEP 4/4] Create the final training file version
echo ------------------------------------------------------------
%PY% scripts\finalize_dataset.py
if errorlevel 1 goto :step_failed
echo.
echo Step 4 done. Final files in: Data\final\ + audit\final_manifest.json
echo.

echo ============================================================
echo   ALL STEPS COMPLETE
echo ============================================================
echo.
echo Final training files:
echo   Data\final\sentiment_awareness_train_final.jsonl
echo   Data\final\sentiment_awareness_val_final.jsonl
echo   Data\final\sentiment_awareness_test_final.jsonl
echo.
pause
exit /b 0

:step_failed
echo.
echo ============================================================
echo   [FAILED] A step exited with an error. Check the output above
echo   and the files in the audit\ folder before re-running.
echo ============================================================
echo.
pause
exit /b 1
