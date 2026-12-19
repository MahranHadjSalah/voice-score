import json
import os
import random

# ─── PATHS (repo-relative) ───────────────────────────────
ROOT       = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INPUT_FILE = os.path.join(ROOT, "Data", "versions", "sentiment_awareness_train_v1.jsonl")
SPLITS_DIR = os.path.join(ROOT, "Data", "splits")
AUDIT_DIR  = os.path.join(ROOT, "audit")
os.makedirs(SPLITS_DIR, exist_ok=True)
os.makedirs(AUDIT_DIR,  exist_ok=True)

TRAIN_FILE   = os.path.join(SPLITS_DIR, "sentiment_awareness_train.jsonl")
VAL_FILE     = os.path.join(SPLITS_DIR, "sentiment_awareness_val.jsonl")
TEST_FILE    = os.path.join(SPLITS_DIR, "sentiment_awareness_test.jsonl")
SUMMARY_FILE = os.path.join(AUDIT_DIR, "split_summary.json")

# ─── SETTINGS ────────────────────────────────────────────
SEED       = 42
TRAIN_RATIO = 0.90
VAL_RATIO   = 0.05
TEST_RATIO  = 0.05

# ─── LOAD ALL ROWS ───────────────────────────────────────
print("=" * 60)
print("  DATASET SPLITTER")
print("=" * 60)

rows = []
with open(INPUT_FILE, "r", encoding="utf-8") as f:
    for line in f:
        line = line.strip()
        if line:
            rows.append(line)

print(f"  Loaded {len(rows)} rows")

# ─── SHUFFLE DETERMINISTICALLY ───────────────────────────
random.seed(SEED)
random.shuffle(rows)

# ─── CALCULATE SPLIT SIZES ───────────────────────────────
total      = len(rows)
train_end  = int(total * TRAIN_RATIO)
val_end    = train_end + int(total * VAL_RATIO)

train_rows = rows[:train_end]
val_rows   = rows[train_end:val_end]
test_rows  = rows[val_end:]

# ─── CHECK NO DUPLICATES ─────────────────────────────────
train_set = set(train_rows)
val_set   = set(val_rows)
test_set  = set(test_rows)

overlap_tv = train_set & val_set
overlap_tt = train_set & test_set
overlap_vt = val_set   & test_set

print(f"  Train/Val overlap  : {len(overlap_tv)}")
print(f"  Train/Test overlap : {len(overlap_tt)}")
print(f"  Val/Test overlap   : {len(overlap_vt)}")

# ─── SAVE SPLITS ─────────────────────────────────────────
def save_split(path, data):
    with open(path, "w", encoding="utf-8") as f:
        for row in data:
            f.write(row + "\n")

save_split(TRAIN_FILE, train_rows)
save_split(VAL_FILE,   val_rows)
save_split(TEST_FILE,  test_rows)

# ─── SAVE SUMMARY ────────────────────────────────────────
summary = {
    "seed": SEED,
    "total_rows": total,
    "train_rows": len(train_rows),
    "val_rows":   len(val_rows),
    "test_rows":  len(test_rows),
    "train_percent": round(len(train_rows) / total * 100, 2),
    "val_percent":   round(len(val_rows)   / total * 100, 2),
    "test_percent":  round(len(test_rows)  / total * 100, 2),
    "duplicates_found": len(overlap_tv) + len(overlap_tt) + len(overlap_vt),
    "output_files": {
        "train": TRAIN_FILE,
        "val":   VAL_FILE,
        "test":  TEST_FILE
    }
}

with open(SUMMARY_FILE, "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=2)

# ─── PRINT RESULT ────────────────────────────────────────
print()
print("=" * 60)
print("  SPLIT COMPLETE")
print("=" * 60)
print(f"  Total rows  : {total}")
print(f"  Train       : {len(train_rows)} rows ({summary['train_percent']}%)")
print(f"  Validation  : {len(val_rows)} rows ({summary['val_percent']}%)")
print(f"  Test        : {len(test_rows)} rows ({summary['test_percent']}%)")
print(f"  Duplicates  : {summary['duplicates_found']}")
print()
print(f"  Files saved to: {SPLITS_DIR}")
print("=" * 60)