"""
finalize_dataset.py — Step 4: build the final training file version.

Takes the three normalized splits, strips off metadata that fine-tuning
APIs don't consume (id, source_call_id, meta), keeping only the chat
`messages` block, and writes a clean training-ready JSONL per split plus
a manifest.

Reads:
    Data/splits/normalized_train.jsonl
    Data/splits/normalized_val.jsonl
    Data/splits/normalized_test.jsonl

Writes:
    Data/final/sentiment_awareness_train_final.jsonl
    Data/final/sentiment_awareness_val_final.jsonl
    Data/final/sentiment_awareness_test_final.jsonl
    audit/final_manifest.json
"""

import hashlib
import json
import os
from datetime import datetime

ROOT       = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPLITS_DIR = os.path.join(ROOT, "Data", "splits")
FINAL_DIR  = os.path.join(ROOT, "Data", "final")
AUDIT_DIR  = os.path.join(ROOT, "audit")
os.makedirs(FINAL_DIR, exist_ok=True)
os.makedirs(AUDIT_DIR, exist_ok=True)

SPLITS = {
    "train": ("normalized_train.jsonl", "sentiment_awareness_train_final.jsonl"),
    "val":   ("normalized_val.jsonl",   "sentiment_awareness_val_final.jsonl"),
    "test":  ("normalized_test.jsonl",  "sentiment_awareness_test_final.jsonl"),
}

MANIFEST_FILE = os.path.join(AUDIT_DIR, "final_manifest.json")


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def finalize(input_path: str, output_path: str) -> dict:
    rows_in   = 0
    rows_out  = 0
    skipped   = 0

    with open(input_path, "r", encoding="utf-8") as fin, \
         open(output_path, "w", encoding="utf-8") as fout:
        for line in fin:
            line = line.strip()
            if not line:
                continue
            rows_in += 1
            try:
                row = json.loads(line)
                messages = row.get("messages")
                if not isinstance(messages, list) or not messages:
                    skipped += 1
                    continue
                # Keep only role+content per message; drop everything else.
                clean_msgs = [
                    {"role": m["role"], "content": m["content"]}
                    for m in messages
                    if "role" in m and "content" in m
                ]
                if not clean_msgs:
                    skipped += 1
                    continue
                fout.write(json.dumps({"messages": clean_msgs}, ensure_ascii=False) + "\n")
                rows_out += 1
            except Exception:
                skipped += 1

    return {
        "input":   input_path,
        "output":  output_path,
        "rows_in": rows_in,
        "rows_out": rows_out,
        "skipped": skipped,
        "sha256":  sha256(output_path) if rows_out else None,
        "size_bytes": os.path.getsize(output_path) if os.path.isfile(output_path) else 0,
    }


print("=" * 60)
print("  STEP 4 — BUILD FINAL TRAINING FILE VERSION")
print("=" * 60)

stats = {}
for split_name, (src_name, dst_name) in SPLITS.items():
    src = os.path.join(SPLITS_DIR, src_name)
    dst = os.path.join(FINAL_DIR, dst_name)
    if not os.path.isfile(src):
        print(f"  [skip] {split_name}: missing input {src}")
        continue
    info = finalize(src, dst)
    stats[split_name] = info
    print(f"  {split_name:5} → {info['rows_out']} rows ({info['size_bytes']} bytes), "
          f"{info['skipped']} skipped")

manifest = {
    "generated_at": datetime.now().isoformat(timespec="seconds"),
    "format": "OpenAI chat fine-tune (messages-only JSONL)",
    "splits": stats,
    "total_rows": sum(s.get("rows_out", 0) for s in stats.values()),
}

with open(MANIFEST_FILE, "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2)

print(f"  Manifest → {MANIFEST_FILE}")
print(f"  Final dir → {FINAL_DIR}")
print("=" * 60)
print("  FINALIZATION COMPLETE")
print("=" * 60)
