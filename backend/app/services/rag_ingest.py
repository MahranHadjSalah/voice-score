"""
rag_ingest.py — Parse uploads and long text into knowledge chunks (Q&A vs general).

Used by app/api/routers/rag.py. Pure parsing helpers are unit-tested.
"""

from __future__ import annotations

import io
import json
from typing import Any, Literal

ChunkKind = Literal["qa", "general"]


def split_general_text(text: str, max_chars: int = 2000, overlap: int = 120) -> list[str]:
    """Split long prose into overlapping segments for embedding / retrieval."""
    text = (text or "").strip()
    if not text:
        return []
    if len(text) <= max_chars:
        return [text]
    chunks: list[str] = []
    start = 0
    n = len(text)
    while start < n:
        end = min(start + max_chars, n)
        piece = text[start:end].strip()
        if piece:
            chunks.append(piece)
        if end >= n:
            break
        start = max(0, end - overlap)
    return chunks


def general_rows_from_plain_text(text: str) -> list[tuple[str, str, ChunkKind]]:
    """(problem_label, solution_body, kind) tuples for DB."""
    rows: list[tuple[str, str, ChunkKind]] = []
    for i, block in enumerate(split_general_text(text)):
        snip = block[:220].replace("\n", " ")
        if len(block) > 220:
            snip += "…"
        rows.append((f"[Knowledge {i + 1}] {snip}", block, "general"))
    return rows


def _normalize_df_columns(df):
    df = df.copy()
    df.columns = [str(c).strip().lower() for c in df.columns]
    return df


def parse_tabular_qa(content: bytes, ext: str) -> list[tuple[str, str]]:
    """Excel / CSV for problem–solution columns."""
    import pandas as pd

    bio = io.BytesIO(content)
    if ext == "csv":
        df = pd.read_csv(bio)
    else:
        df = pd.read_excel(bio)
    df = _normalize_df_columns(df)
    problem_col = next(
        (c for c in df.columns if "problem" in c or "issue" in c or "question" in c),
        None,
    )
    solution_col = next(
        (c for c in df.columns if "solution" in c or "answer" in c or "resolution" in c),
        None,
    )
    if not problem_col or not solution_col:
        raise ValueError(
            f"Q&A mode: need problem + solution columns. Found: {list(df.columns)}"
        )
    rows = df[[problem_col, solution_col]].dropna().values.tolist()
    return [(str(a).strip(), str(b).strip()) for a, b in rows if str(a).strip() and str(b).strip()]


def parse_tabular_general(content: bytes, ext: str) -> list[tuple[str, str, ChunkKind]]:
    """
    General knowledge from spreadsheet: use column content|text|body|knowledge,
    else first textual column, one chunk per non-empty row (split long cells).
    """
    import pandas as pd

    bio = io.BytesIO(content)
    if ext == "csv":
        df = pd.read_csv(bio)
    else:
        df = pd.read_excel(bio)
    df = _normalize_df_columns(df)
    preferred = next(
        (c for c in df.columns if c in ("content", "text", "body", "knowledge", "description")),
        None,
    )
    if preferred:
        series = df[preferred].dropna().astype(str)
    else:
        # first object/string column with average length > 20
        best = None
        for c in df.columns:
            col = df[c].dropna().astype(str)
            if col.empty:
                continue
            avg = col.str.len().mean()
            if best is None or avg > best[1]:
                best = (c, avg)
        if not best:
            raise ValueError("General mode: spreadsheet has no text columns.")
        series = df[best[0]].dropna().astype(str)

    out: list[tuple[str, str, ChunkKind]] = []
    for cell in series:
        cell = cell.strip()
        if not cell or cell.lower() == "nan":
            continue
        for prob, sol, ck in general_rows_from_plain_text(cell):
            out.append((prob, sol, ck))
    if not out:
        raise ValueError("General mode: no non-empty cells found.")
    return out


def extract_pdf_text(content: bytes) -> str:
    try:
        from pypdf import PdfReader
    except ImportError as e:  # pragma: no cover
        raise ValueError("PDF support requires the 'pypdf' package.") from e
    reader = PdfReader(io.BytesIO(content))
    parts: list[str] = []
    for page in reader.pages:
        t = page.extract_text() or ""
        if t.strip():
            parts.append(t)
    return "\n\n".join(parts).strip()


def parse_json_knowledge(content: bytes, default_kind: ChunkKind) -> list[tuple[str, str, ChunkKind]]:
    """
    Accepts:
    - {"knowledge_kind":"qa"|"general", "entries":[{"problem","solution"}...]}
    - {"knowledge_kind":"...", "text":"..."} or {"content":"..."} for general
    - {"sections":["..."]} or {"paragraphs":["..."]} for general
    - [{"problem","solution"}, ...] for QA
    - ["string", ...] for general
    """
    raw = json.loads(content.decode("utf-8-sig"))
    kind: ChunkKind = default_kind

    if isinstance(raw, dict):
        k = raw.get("knowledge_kind") or raw.get("kind")
        if k in ("qa", "general"):
            kind = k  # type: ignore[assignment]
        if kind == "general":
            if "text" in raw or "content" in raw:
                text = str(raw.get("text") or raw.get("content") or "")
                return general_rows_from_plain_text(text)
            for key in ("sections", "paragraphs", "chunks", "items"):
                if key in raw and isinstance(raw[key], list):
                    buf = "\n\n".join(str(x) for x in raw[key] if str(x).strip())
                    return general_rows_from_plain_text(buf)
            raise ValueError("General JSON: expected 'text', 'content', or 'sections' array.")
        entries = raw.get("entries") or raw.get("pairs") or raw.get("qa")
        if not isinstance(entries, list):
            raise ValueError("Q&A JSON: expected 'entries' array.")
        out: list[tuple[str, str, ChunkKind]] = []
        for item in entries:
            if not isinstance(item, dict):
                continue
            p = (
                item.get("problem")
                or item.get("question")
                or item.get("issue")
                or item.get("q")
            )
            s = (
                item.get("solution")
                or item.get("answer")
                or item.get("resolution")
                or item.get("a")
            )
            if p and s:
                out.append((str(p).strip(), str(s).strip(), "qa"))
        if not out:
            raise ValueError("Q&A JSON: no valid problem/solution pairs.")
        return out

    if isinstance(raw, list):
        if not raw:
            raise ValueError("Empty JSON array.")
        if isinstance(raw[0], dict) and default_kind == "qa":
            out2: list[tuple[str, str, ChunkKind]] = []
            for item in raw:
                if not isinstance(item, dict):
                    continue
                p = item.get("problem") or item.get("question")
                s = item.get("solution") or item.get("answer")
                if p and s:
                    out2.append((str(p).strip(), str(s).strip(), "qa"))
            if out2:
                return out2
            raise ValueError("Q&A JSON array: dict items must include problem/solution (or question/answer).")
        if isinstance(raw[0], dict) and default_kind == "general":
            buf_parts: list[str] = []
            for item in raw:
                if not isinstance(item, dict):
                    continue
                c = item.get("content") or item.get("text") or item.get("body")
                if c and str(c).strip():
                    buf_parts.append(str(c).strip())
            buf = "\n\n".join(buf_parts)
            if buf:
                return general_rows_from_plain_text(buf)
            raise ValueError("General JSON array: each object should have content, text, or body.")
        text = "\n\n".join(str(x) for x in raw if str(x).strip())
        return general_rows_from_plain_text(text)

    raise ValueError("Unsupported JSON structure.")


def coerce_manual_entries(
    entries: list[dict[str, Any]],
    knowledge_kind: ChunkKind,
) -> list[tuple[str, str, ChunkKind]]:
    """Normalize manual API payloads into (problem, solution, chunk_kind) rows."""
    rows: list[tuple[str, str, ChunkKind]] = []
    if knowledge_kind == "general":
        for e in entries:
            c = (e.get("content") or e.get("text") or "").strip()
            if not c:
                continue
            rows.extend(general_rows_from_plain_text(c))
        return rows

    for e in entries:
        p = (e.get("problem") or e.get("question") or "").strip()
        s = (e.get("solution") or e.get("answer") or "").strip()
        if p and s:
            rows.append((p, s, "qa"))
    return rows
