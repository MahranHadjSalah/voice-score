import json
import os
from collections import defaultdict

# ─── PATHS (repo-relative) ───────────────────────────────
ROOT       = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INPUT_FILE = os.path.join(ROOT, "Data", "versions", "sentiment_awareness_train_v1.jsonl")
OUTPUT_DIR = os.path.join(ROOT, "audit")
os.makedirs(OUTPUT_DIR, exist_ok=True)

SUMMARY_FILE = os.path.join(OUTPUT_DIR, "validation_summary.json")
BAD_ROWS_FILE = os.path.join(OUTPUT_DIR, "bad_rows.jsonl")
SCHEMA_FILE   = os.path.join(OUTPUT_DIR, "schema_report.json")

# ─── EXPECTED SCHEMA KEYS ────────────────────────────────
REQUIRED_KEYS = [
    "customer_emotion_final",
    "dominant_emotions",
    "sentiment_score",
    "satisfaction_score",
    "engagement_score",
    "empathy_needed",
    "reassurance_needed",
    "frustration_level",
    "trust_level",
    "confusion_level",
    "vulnerability_signal",
    "manipulation_risk",
    "professionalism_score",
    "response_style_recommendation",
    "escalation_needed",
    "unsafe_patterns_detected",
    "summary"
]

# ─── COUNTERS ────────────────────────────────────────────
total_rows        = 0
valid_rows        = 0
bad_rows          = []
missing_keys_map  = defaultdict(int)   # key → how many rows missing it
extra_keys_map    = defaultdict(int)   # key → how many rows have it extra
schema_key_sets   = []                 # collect all key sets found

print("=" * 60)
print("  SENTIMENT AWARENESS DATASET VALIDATOR")
print("=" * 60)

with open(INPUT_FILE, "r", encoding="utf-8") as f:
    for line_num, line in enumerate(f, start=1):
        total_rows += 1
        row_errors = []
        line = line.strip()

        # ── Check 1: valid JSON line ──────────────────────
        try:
            row = json.loads(line)
        except json.JSONDecodeError as e:
            row_errors.append(f"Invalid JSON: {e}")
            bad_rows.append({"line": line_num, "errors": row_errors, "raw": line[:200]})
            continue

        # ── Check 2: has messages array ───────────────────
        if "messages" not in row:
            row_errors.append("Missing 'messages' key")
        elif not isinstance(row["messages"], list):
            row_errors.append("'messages' is not a list")
        else:
            messages = row["messages"]
            roles_found = [m.get("role") for m in messages]

            # ── Check 3: each message has role + content ──
            for i, msg in enumerate(messages):
                if "role" not in msg:
                    row_errors.append(f"Message {i} missing 'role'")
                if "content" not in msg:
                    row_errors.append(f"Message {i} missing 'content'")

            # ── Check 4: assistant content is valid JSON ──
            assistant_msgs = [m for m in messages if m.get("role") == "assistant"]
            if not assistant_msgs:
                row_errors.append("No assistant message found")
            else:
                for ast in assistant_msgs:
                    content = ast.get("content", "")
                    try:
                        parsed = json.loads(content)

                        # ── Check 5: schema keys ──────────
                        found_keys   = set(parsed.keys())
                        required_set = set(REQUIRED_KEYS)

                        missing = required_set - found_keys
                        extra   = found_keys - required_set

                        for k in missing:
                            missing_keys_map[k] += 1
                            row_errors.append(f"Assistant JSON missing key: '{k}'")

                        for k in extra:
                            extra_keys_map[k] += 1

                        schema_key_sets.append(sorted(list(found_keys)))

                    except json.JSONDecodeError as e:
                        row_errors.append(f"Assistant content is not valid JSON: {e}")

        # ── Result for this row ───────────────────────────
        if row_errors:
            bad_rows.append({
                "line": line_num,
                "id": row.get("id", "unknown"),
                "errors": row_errors
            })
        else:
            valid_rows += 1

        # ── Progress every 500 rows ───────────────────────
        if line_num % 500 == 0:
            print(f"  Checked {line_num} rows... ({len(bad_rows)} issues so far)")

# ─── SCHEMA CONSISTENCY ──────────────────────────────────
unique_schemas = [list(x) for x in set(tuple(s) for s in schema_key_sets)]
schema_consistent = len(unique_schemas) == 1

# ─── SAVE BAD ROWS ───────────────────────────────────────
with open(BAD_ROWS_FILE, "w", encoding="utf-8") as f:
    for row in bad_rows:
        f.write(json.dumps(row) + "\n")

# ─── SAVE SCHEMA REPORT ──────────────────────────────────
schema_report = {
    "schema_consistent": schema_consistent,
    "unique_schema_variants_found": len(unique_schemas),
    "required_keys": REQUIRED_KEYS,
    "missing_keys_across_rows": dict(missing_keys_map),
    "extra_keys_across_rows": dict(extra_keys_map),
    "schema_variants": unique_schemas[:10]   # show max 10 variants
}
with open(SCHEMA_FILE, "w", encoding="utf-8") as f:
    json.dump(schema_report, f, indent=2)

# ─── SAVE SUMMARY ────────────────────────────────────────
summary = {
    "input_file": INPUT_FILE,
    "total_rows": total_rows,
    "valid_rows": valid_rows,
    "bad_rows": len(bad_rows),
    "pass_rate_percent": round((valid_rows / total_rows) * 100, 2) if total_rows else 0,
    "schema_consistent": schema_consistent,
    "missing_keys_summary": dict(missing_keys_map),
    "ready_to_train": len(bad_rows) == 0 and schema_consistent
}
with open(SUMMARY_FILE, "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=2)

# ─── PRINT FINAL REPORT ──────────────────────────────────
print()
print("=" * 60)
print("  VALIDATION COMPLETE")
print("=" * 60)
print(f"  Total rows     : {total_rows}")
print(f"  Valid rows     : {valid_rows}")
print(f"  Bad rows       : {len(bad_rows)}")
print(f"  Pass rate      : {summary['pass_rate_percent']}%")
print(f"  Schema consistent: {schema_consistent}")
print()
if summary["ready_to_train"]:
    print("  ✅ DATASET IS READY TO TRAIN")
else:
    print("  ❌ DATASET HAS ISSUES — fix before training")
    print(f"     → Check: {BAD_ROWS_FILE}")
print()
print(f"  Reports saved to: {OUTPUT_DIR}")
print("=" * 60)