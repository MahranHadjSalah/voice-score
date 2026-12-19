"""Unit tests for RAG ingestion helpers (no database)."""

from __future__ import annotations

import json

import pytest

from app.services.rag_ingest import (
    coerce_manual_entries,
    general_rows_from_plain_text,
    parse_json_knowledge,
    split_general_text,
)


def test_split_general_text_short():
    assert split_general_text("hello") == ["hello"]


def test_split_general_text_long():
    text = "word " * 2000
    parts = split_general_text(text, max_chars=500, overlap=50)
    assert len(parts) >= 3
    assert all(len(p) <= 500 for p in parts)


def test_general_rows_from_plain_text():
    rows = general_rows_from_plain_text("Line one.\n\nLine two.")
    assert len(rows) >= 1
    prob, sol, kind = rows[0]
    assert kind == "general"
    assert "Knowledge" in prob
    assert "Line" in sol


def test_parse_json_qa_dict():
    raw = {
        "knowledge_kind": "qa",
        "entries": [{"problem": "P1", "solution": "S1"}, {"question": "Q2", "answer": "A2"}],
    }
    rows = parse_json_knowledge(json.dumps(raw).encode(), "qa")
    assert len(rows) == 2
    assert all(r[2] == "qa" for r in rows)


def test_parse_json_general_text():
    raw = {"knowledge_kind": "general", "text": "Some long reference " * 50}
    rows = parse_json_knowledge(json.dumps(raw).encode(), "general")
    assert rows
    assert all(r[2] == "general" for r in rows)


def test_parse_json_general_array_strings():
    rows = parse_json_knowledge(json.dumps(["a", "b", "c"]).encode(), "general")
    assert rows


def test_coerce_manual_qa():
    rows = coerce_manual_entries(
        [{"problem": "x", "solution": "y"}, {"question": "q", "answer": "a"}],
        "qa",
    )
    assert len(rows) == 2


def test_coerce_manual_general():
    rows = coerce_manual_entries(
        [{"content": "short"}, {"text": "another " * 400}],
        "general",
    )
    assert rows
    assert all(r[2] == "general" for r in rows)


def test_parse_json_qa_array_errors():
    with pytest.raises(ValueError):
        parse_json_knowledge(json.dumps([{"foo": 1}]).encode(), "qa")
