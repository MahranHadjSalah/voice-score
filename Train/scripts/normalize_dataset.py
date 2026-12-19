import json
import os

# ─── PATHS (repo-relative) ───────────────────────────────
ROOT       = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPLITS_DIR = os.path.join(ROOT, "Data", "splits")
AUDIT_DIR  = os.path.join(ROOT, "audit")
os.makedirs(SPLITS_DIR, exist_ok=True)
os.makedirs(AUDIT_DIR,  exist_ok=True)

INPUT_TRAIN = os.path.join(SPLITS_DIR, "sentiment_awareness_train.jsonl")
INPUT_VAL   = os.path.join(SPLITS_DIR, "sentiment_awareness_val.jsonl")
INPUT_TEST  = os.path.join(SPLITS_DIR, "sentiment_awareness_test.jsonl")

OUTPUT_TRAIN = os.path.join(SPLITS_DIR, "normalized_train.jsonl")
OUTPUT_VAL   = os.path.join(SPLITS_DIR, "normalized_val.jsonl")
OUTPUT_TEST  = os.path.join(SPLITS_DIR, "normalized_test.jsonl")

REPORT_FILE  = os.path.join(AUDIT_DIR, "normalization_report.json")
DROPPED_FILE = os.path.join(AUDIT_DIR, "dropped_rows_after_normalization.jsonl")

# ─── SCHEMA DEFAULTS ─────────────────────────────────────
SCHEMA_DEFAULTS = {
    "customer_emotion_final":        "neutral",
    "dominant_emotions":             [],
    "sentiment_score":               5.0,
    "satisfaction_score":            5,
    "engagement_score":              5,
    "empathy_needed":                "medium",
    "reassurance_needed":            "medium",
    "frustration_level":             "low",
    "trust_level":                   "medium",
    "confusion_level":               "low",
    "vulnerability_signal":          False,
    "manipulation_risk":             "low",
    "professionalism_score":         5,
    "response_style_recommendation": [],
    "escalation_needed":             False,
    "unsafe_patterns_detected":      [],
    "summary":                       ""
}

# ─── ALLOWED VALUES ──────────────────────────────────────
ALLOWED_LOW_MED_HIGH = {"low", "medium", "high"}

# ─── NORMALIZE ONE ASSISTANT OUTPUT ──────────────────────
def normalize_assistant(raw_json: dict) -> dict:
    out = {}

    for key, default in SCHEMA_DEFAULTS.items():
        val = raw_json.get(key, default)

        # Normalize low/medium/high fields
        if key in {"empathy_needed", "reassurance_needed", "frustration_level",
                   "trust_level", "confusion_level", "manipulation_risk"}:
            if isinstance(val, str):
                val = val.lower().strip()
            if val not in ALLOWED_LOW_MED_HIGH:
                val = default

        # Clamp numeric scores
        elif key == "sentiment_score":
            try:
                val = round(max(0.0, min(10.0, float(val))), 2)
            except:
                val = default

        elif key in {"satisfaction_score", "engagement_score", "professionalism_score"}:
            try:
                val = int(max(0, min(10, int(val))))
            except:
                val = default

        # Ensure booleans
        elif key in {"vulnerability_signal", "escalation_needed"}:
            if not isinstance(val, bool):
                val = str(val).lower() in {"true", "1", "yes"}

        # Ensure lists
        elif key in {"dominant_emotions", "response_style_recommendation",
                     "unsafe_patterns_detected"}:
            if not isinstance(val, list):
                val = [val] if val else []

        # Ensure string
        elif key in {"customer_emotion_final", "summary"}:
            if not isinstance(val, str):
                val = str(val) if val else default

        out[key] = val

    return out

# ─── PROCESS ONE FILE ────────────────────────────────────
def process_file(input_path, output_path, split_name, stats, dropped_writer):
    normalized   = 0
    dropped      = 0
    fixed_fields = 0

    with open(input_path, "r", encoding="utf-8") as fin, \
         open(output_path, "w", encoding="utf-8") as fout:

        for line_num, line in enumerate(fin, start=1):
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
                messages = row.get("messages", [])

                new_messages = []
                for msg in messages:
                    if msg.get("role") == "assistant":
                        raw = json.loads(msg["content"])
                        clean = normalize_assistant(raw)

                        # Count how many fields were defaulted/fixed
                        for k in SCHEMA_DEFAULTS:
                            if k not in raw:
                                fixed_fields += 1

                        msg = {**msg, "content": json.dumps(clean, ensure_ascii=False)}
                    new_messages.append(msg)

                row["messages"] = new_messages
                fout.write(json.dumps(row, ensure_ascii=False) + "\n")
                normalized += 1

            except Exception as e:
                dropped += 1
                dropped_writer.write(json.dumps({
                    "split": split_name,
                    "line": line_num,
                    "error": str(e)
                }) + "\n")

    stats[split_name] = {
        "input":        input_path,
        "output":       output_path,
        "normalized":   normalized,
        "dropped":      dropped,
        "fields_fixed": fixed_fields
    }
    print(f"  {split_name:10} → {normalized} rows normalized, "
          f"{dropped} dropped, {fixed_fields} fields fixed")

# ─── MAIN ────────────────────────────────────────────────
print("=" * 60)
print("  SCHEMA NORMALIZER")
print("=" * 60)

stats = {}

with open(DROPPED_FILE, "w", encoding="utf-8") as dropped_writer:
    process_file(INPUT_TRAIN, OUTPUT_TRAIN, "train", stats, dropped_writer)
    process_file(INPUT_VAL,   OUTPUT_VAL,   "val",   stats, dropped_writer)
    process_file(INPUT_TEST,  OUTPUT_TEST,  "test",  stats, dropped_writer)

# ─── SAVE REPORT ─────────────────────────────────────────
report = {
    "schema_enforced": list(SCHEMA_DEFAULTS.keys()),
    "splits": stats,
    "total_normalized": sum(s["normalized"] for s in stats.values()),
    "total_dropped":    sum(s["dropped"]    for s in stats.values()),
    "total_fixed":      sum(s["fields_fixed"] for s in stats.values()),
}

with open(REPORT_FILE, "w", encoding="utf-8") as f:
    json.dump(report, f, indent=2)

print()
print("=" * 60)
print("  NORMALIZATION COMPLETE")
print("=" * 60)
print(f"  Total normalized : {report['total_normalized']}")
print(f"  Total dropped    : {report['total_dropped']}")
print(f"  Fields auto-fixed: {report['total_fixed']}")
print()
print(f"  Normalized files → {SPLITS_DIR}")
print(f"  Report           → {REPORT_FILE}")
print("=" * 60)