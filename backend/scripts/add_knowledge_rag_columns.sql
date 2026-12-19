-- Run once against an existing PostgreSQL database if you already had
-- knowledge_documents / knowledge_chunks before adding RAG modes.
-- Safe to re-run (uses IF NOT EXISTS where supported).

ALTER TABLE knowledge_documents
  ADD COLUMN IF NOT EXISTS knowledge_kind VARCHAR(20) NOT NULL DEFAULT 'qa';

ALTER TABLE knowledge_chunks
  ADD COLUMN IF NOT EXISTS chunk_kind VARCHAR(20) NOT NULL DEFAULT 'qa';

-- Optional: backfill legacy rows (already default above)

COMMENT ON COLUMN knowledge_documents.knowledge_kind IS 'qa = problem/solution; general = prose knowledge';
COMMENT ON COLUMN knowledge_chunks.chunk_kind IS 'qa | general — how the agent formats context';
