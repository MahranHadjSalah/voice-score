"""
define_schema.py — Step 3: write the canonical target output schema.

This is the single source of truth for what every assistant JSON in the
training file must look like. Writes:
    schema/target_output_schema.json   (machine-readable JSON Schema)
    audit/schema_definition.json       (human summary)
"""

import json
import os
from datetime import datetime

ROOT       = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCHEMA_DIR = os.path.join(ROOT, "schema")
AUDIT_DIR  = os.path.join(ROOT, "audit")
os.makedirs(SCHEMA_DIR, exist_ok=True)
os.makedirs(AUDIT_DIR,  exist_ok=True)

JSON_SCHEMA_FILE = os.path.join(SCHEMA_DIR, "target_output_schema.json")
SUMMARY_FILE     = os.path.join(AUDIT_DIR,  "schema_definition.json")

LOW_MED_HIGH = ["low", "medium", "high"]

# ─── JSON Schema (Draft-07) for the assistant's reply ──────────────────────
target_schema = {
    "$schema": "http://json-schema.org/draft-07/schema#",
    "title": "SentimentAwarenessAssessment",
    "type": "object",
    "additionalProperties": False,
    "required": [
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
    ],
    "properties": {
        "customer_emotion_final":        {"type": "string", "minLength": 1},
        "dominant_emotions":             {"type": "array",  "items": {"type": "string"}},
        "sentiment_score":               {"type": "number", "minimum": 0,  "maximum": 10},
        "satisfaction_score":            {"type": "integer","minimum": 0,  "maximum": 10},
        "engagement_score":              {"type": "integer","minimum": 0,  "maximum": 10},
        "empathy_needed":                {"type": "string", "enum": LOW_MED_HIGH},
        "reassurance_needed":            {"type": "string", "enum": LOW_MED_HIGH},
        "frustration_level":             {"type": "string", "enum": LOW_MED_HIGH},
        "trust_level":                   {"type": "string", "enum": LOW_MED_HIGH},
        "confusion_level":               {"type": "string", "enum": LOW_MED_HIGH},
        "vulnerability_signal":          {"type": "boolean"},
        "manipulation_risk":             {"type": "string", "enum": LOW_MED_HIGH},
        "professionalism_score":         {"type": "integer","minimum": 0,  "maximum": 10},
        "response_style_recommendation": {"type": "array",  "items": {"type": "string"}},
        "escalation_needed":             {"type": "boolean"},
        "unsafe_patterns_detected":      {"type": "array",  "items": {"type": "string"}},
        "summary":                       {"type": "string"}
    }
}

# ─── Human-friendly summary (mirrors what normalize_dataset.py enforces) ───
summary = {
    "generated_at": datetime.now().isoformat(timespec="seconds"),
    "purpose": (
        "Canonical schema every assistant JSON in the training set must match. "
        "Used by validate_dataset.py and normalize_dataset.py."
    ),
    "fields": {
        "customer_emotion_final":        {"type": "string",      "default": "neutral"},
        "dominant_emotions":             {"type": "list<string>","default": []},
        "sentiment_score":               {"type": "float 0-10",  "default": 5.0},
        "satisfaction_score":            {"type": "int 0-10",    "default": 5},
        "engagement_score":              {"type": "int 0-10",    "default": 5},
        "empathy_needed":                {"type": "enum",        "values": LOW_MED_HIGH, "default": "medium"},
        "reassurance_needed":            {"type": "enum",        "values": LOW_MED_HIGH, "default": "medium"},
        "frustration_level":             {"type": "enum",        "values": LOW_MED_HIGH, "default": "low"},
        "trust_level":                   {"type": "enum",        "values": LOW_MED_HIGH, "default": "medium"},
        "confusion_level":               {"type": "enum",        "values": LOW_MED_HIGH, "default": "low"},
        "vulnerability_signal":          {"type": "boolean",     "default": False},
        "manipulation_risk":             {"type": "enum",        "values": LOW_MED_HIGH, "default": "low"},
        "professionalism_score":         {"type": "int 0-10",    "default": 5},
        "response_style_recommendation": {"type": "list<string>","default": []},
        "escalation_needed":             {"type": "boolean",     "default": False},
        "unsafe_patterns_detected":      {"type": "list<string>","default": []},
        "summary":                       {"type": "string",      "default": ""}
    },
    "schema_file": JSON_SCHEMA_FILE
}

print("=" * 60)
print("  STEP 3 — DEFINE TARGET OUTPUT SCHEMA")
print("=" * 60)

with open(JSON_SCHEMA_FILE, "w", encoding="utf-8") as f:
    json.dump(target_schema, f, indent=2)
print(f"  JSON Schema  → {JSON_SCHEMA_FILE}")

with open(SUMMARY_FILE, "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=2)
print(f"  Summary      → {SUMMARY_FILE}")

print(f"  Fields locked: {len(target_schema['required'])}")
print("=" * 60)
print("  SCHEMA DEFINITION COMPLETE")
print("=" * 60)
