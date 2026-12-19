"""
rag.py — Embedding generation and semantic retrieval for the knowledge base.

Embedding strategy:
  - Primary  : OpenAI text-embedding-3-small (requires OPENAI_API_KEY)
  - Fallback : keyword overlap scoring (no API key needed)
"""

from __future__ import annotations

import asyncio
import math
import re
import uuid
from typing import TYPE_CHECKING, Optional

import numpy as np

from config import get_settings

if TYPE_CHECKING:
    from database import KnowledgeChunk, KnowledgeDocument
    from sqlalchemy.ext.asyncio import AsyncSession

settings = get_settings()

_STOPWORDS = {
    "a",
    "an",
    "and",
    "are",
    "at",
    "do",
    "does",
    "for",
    "how",
    "i",
    "in",
    "is",
    "it",
    "me",
    "my",
    "of",
    "on",
    "or",
    "the",
    "to",
    "what",
    "when",
    "where",
    "why",
    "with",
    "working",
    "today",
    "help",
    "please",
    "issue",
    "problem",
    "thanks",
}


# ---------------------------------------------------------------------------
# Embedding
# ---------------------------------------------------------------------------

def _openai_embed(text: str) -> list[float] | None:
    """Call OpenAI embeddings API. Returns None on failure / no key."""
    if not settings.OPENAI_API_KEY:
        return None
    try:
        from openai import OpenAI
        client = OpenAI(api_key=settings.OPENAI_API_KEY)
        response = client.embeddings.create(
            model="text-embedding-3-small",
            input=text[:8000],   # hard limit
        )
        return response.data[0].embedding
    except Exception as exc:
        print(f"[RAG] Embedding API error: {exc}")
        return None


def embed_text(text: str) -> list[float] | None:
    """Return an embedding vector for *text*, or None if unavailable."""
    return _openai_embed(text)


# ---------------------------------------------------------------------------
# Similarity & retrieval
# ---------------------------------------------------------------------------

def _cosine(a: list[float], b: list[float]) -> float:
    va, vb = np.array(a, dtype=np.float32), np.array(b, dtype=np.float32)
    denom = np.linalg.norm(va) * np.linalg.norm(vb)
    return float(np.dot(va, vb) / denom) if denom > 1e-9 else 0.0


def _keyword_score(query: str, chunk: "KnowledgeChunk") -> float:
    """
    Simple TF-IDF-style keyword overlap as fallback when no embeddings exist.
    Returns a score in [0, 1].
    """
    def tokenize(t: str) -> set[str]:
        return {
            token
            for token in re.findall(r"\w+", t.lower())
            if token not in _STOPWORDS
        }

    q_tokens = tokenize(query)
    problem_tokens = tokenize(chunk.problem or "")
    solution_tokens = tokenize(chunk.solution or "")
    if not q_tokens:
        return 0.0

    problem_overlap = len(q_tokens & problem_tokens)
    solution_overlap = len(q_tokens & solution_tokens)

    if not problem_tokens and not solution_tokens:
        return 0.0

    problem_score = (
        problem_overlap / math.sqrt(len(q_tokens) * len(problem_tokens))
        if problem_tokens
        else 0.0
    )
    solution_score = (
        solution_overlap / math.sqrt(len(q_tokens) * len(solution_tokens))
        if solution_tokens
        else 0.0
    )

    return (problem_score * 1.35) + (solution_score * 0.35)


def keyword_match_details(query: str, chunk: "KnowledgeChunk") -> dict[str, float | int | bool]:
    def tokenize(t: str) -> set[str]:
        return {
            token
            for token in re.findall(r"\w+", t.lower())
            if token not in _STOPWORDS
        }

    q_tokens = tokenize(query)
    problem_tokens = tokenize(chunk.problem or "")
    solution_tokens = tokenize(chunk.solution or "")
    overlap_problem = q_tokens & problem_tokens
    overlap_solution = q_tokens & solution_tokens
    normalized_query = (query or "").strip().lower()
    normalized_problem = (chunk.problem or "").strip().lower()

    return {
        "score": _keyword_score(query, chunk),
        "problem_overlap_count": len(overlap_problem),
        "solution_overlap_count": len(overlap_solution),
        "meaningful_overlap_count": len({token for token in overlap_problem if len(token) >= 4}),
        "exact_problem_match": bool(normalized_problem and normalized_problem in normalized_query),
    }


def retrieve_top_k_for_agent(
    query: str,
    chunks: list["KnowledgeChunk"],
    k: int | None = None,
) -> list["KnowledgeChunk"]:
    """
    Like retrieve_top_k, but only keeps chunks whose similarity score clears a minimum.
    Reduces wrong-topic answers when the KB contains many unrelated entries.
    """
    if k is None:
        k = settings.RAG_TOP_K

    if not chunks:
        return []

    query_embedding = embed_text(query)

    scored: list[tuple["KnowledgeChunk", float, str]] = []
    for c in chunks:
        if query_embedding is not None and c.embedding is not None:
            s = _cosine(query_embedding, c.embedding)
            kind = "cos"
            min_s = settings.RAG_MIN_RELEVANCE_COSINE
        else:
            s = _keyword_score(query, c)
            kind = "kw"
            min_s = settings.RAG_MIN_RELEVANCE_KEYWORD

        if s >= min_s:
            scored.append((c, s, kind))

    scored.sort(key=lambda x: x[1], reverse=True)
    return [c for c, _, _ in scored[:k]]


def retrieve_top_k(
    query: str,
    chunks: list["KnowledgeChunk"],
    k: int | None = None,
) -> list["KnowledgeChunk"]:
    """
    Return the *k* most relevant chunks for *query*.
    Uses cosine similarity on embeddings when available, keyword overlap otherwise.
    """
    if k is None:
        k = settings.RAG_TOP_K

    if not chunks:
        return []

    query_embedding = embed_text(query)

    if query_embedding is not None:
        # Use cosine similarity only for chunks that have embeddings
        embedded = [(c, _cosine(query_embedding, c.embedding)) for c in chunks if c.embedding]
        no_embed = [(c, _keyword_score(query, c)) for c in chunks if not c.embedding]
    else:
        embedded = []
        no_embed = [(c, _keyword_score(query, c)) for c in chunks]

    scored = sorted(embedded + no_embed, key=lambda x: x[1], reverse=True)
    return [c for c, _ in scored[:k]]


# ---------------------------------------------------------------------------
# Persistence helpers (used by ticket resolution to feed the KB)
# ---------------------------------------------------------------------------

async def _embed_and_save_async(chunk_ids: list[uuid.UUID]) -> None:
    """Background task: embed chunks and persist in a fresh session."""
    if not chunk_ids:
        return
    try:
        from database import AsyncSessionLocal, KnowledgeChunk
        from sqlalchemy import select
        async with AsyncSessionLocal() as db:
            result = await db.execute(
                select(KnowledgeChunk).where(KnowledgeChunk.id.in_(chunk_ids))
            )
            chunks = result.scalars().all()
            for chunk in chunks:
                if chunk.embedding is None:
                    chunk.embedding = await asyncio.to_thread(
                        embed_text, f"{chunk.problem} {chunk.solution}"
                    )
            await db.commit()
    except Exception as exc:
        print(f"[RAG] Background embedding failed: {exc}")


async def add_qa_to_knowledge_base(
    db: "AsyncSession",
    *,
    problem: str,
    solution: str,
    title: Optional[str] = None,
    admin_id: Optional[uuid.UUID] = None,
    source_type: str = "ticket",
) -> "KnowledgeDocument":
    """
    Add a single problem/solution pair to the knowledge base as a 1-chunk document.
    Triggers background embedding so future agent queries can match it.
    """
    from database import KnowledgeChunk, KnowledgeDocument

    problem = (problem or "").strip()
    solution = (solution or "").strip()
    if not problem or not solution:
        raise ValueError("problem and solution are required")

    final_title = (title or problem[:120]).strip() or problem[:120]

    doc = KnowledgeDocument(
        admin_id=admin_id,
        title=final_title,
        source_type=source_type,
        filename=None,
        entry_count=1,
        knowledge_kind="qa",
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)

    chunk = KnowledgeChunk(
        document_id=doc.id,
        chunk_kind="qa",
        problem=problem,
        solution=solution,
    )
    db.add(chunk)
    await db.commit()
    await db.refresh(chunk)

    asyncio.create_task(_embed_and_save_async([chunk.id]))
    return doc
