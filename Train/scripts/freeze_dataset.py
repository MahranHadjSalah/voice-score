"""
freeze_dataset.py — Step 1A: snapshot the raw file into versions/v1.

Reads:  Data/raw/sentiment_awareness_train_raw.jsonl
Writes: Data/versions/sentiment_awareness_train_v1.jsonl   (byte copy)
        audit/freeze_notes.txt                              (size + date)

Skips the copy if the destination is already identical, so re-running
is safe.
"""

import hashlib
import os
import shutil
from datetime import datetime

ROOT        = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_FILE    = os.path.join(ROOT, "Data", "raw",      "sentiment_awareness_train_raw.jsonl")
VERSION_FILE= os.path.join(ROOT, "Data", "versions", "sentiment_awareness_train_v1.jsonl")
NOTES_FILE  = os.path.join(ROOT, "audit", "freeze_notes.txt")

os.makedirs(os.path.dirname(VERSION_FILE), exist_ok=True)
os.makedirs(os.path.dirname(NOTES_FILE),   exist_ok=True)


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


print("=" * 60)
print("  STEP 1A — DATASET FREEZE")
print("=" * 60)

if not os.path.isfile(RAW_FILE):
    raise SystemExit(f"  Raw file not found: {RAW_FILE}")

raw_hash = sha256(RAW_FILE)
raw_size = os.path.getsize(RAW_FILE)

if os.path.isfile(VERSION_FILE) and sha256(VERSION_FILE) == raw_hash:
    print(f"  v1 already matches raw (sha256 {raw_hash[:12]}…) — no copy needed.")
else:
    shutil.copyfile(RAW_FILE, VERSION_FILE)
    print(f"  Copied raw → {VERSION_FILE}")

with open(NOTES_FILE, "w", encoding="utf-8") as f:
    f.write(f"Dataset frozen on {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}\n")
    f.write(f"Source file: {os.path.basename(RAW_FILE)}\n")
    f.write(f"File size: {raw_size} bytes\n")
    f.write(f"SHA-256: {raw_hash}\n")
    f.write("Status: raw copy frozen, ready for validation\n")

print(f"  Freeze notes → {NOTES_FILE}")
print("=" * 60)
print("  FREEZE COMPLETE")
print("=" * 60)
