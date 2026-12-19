#!/usr/bin/env python3
"""Add/repair desktop monitoring tables and columns for existing databases."""

from __future__ import annotations

import asyncio
import os
import sys

from sqlalchemy import text

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)


STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS desktop_sessions (
        id UUID PRIMARY KEY,
        machine_id VARCHAR(100) NOT NULL,
        machine_name VARCHAR(255),
        session_id VARCHAR(100) UNIQUE NOT NULL,
        app_version VARCHAR(50),
        started_at TIMESTAMPTZ,
        ended_at TIMESTAMPTZ,
        duration_seconds INTEGER,
        is_active BOOLEAN,
        user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
        teleop_name VARCHAR(255),
        status VARCHAR(20),
        last_ping TIMESTAMPTZ
    )
    """,
    "ALTER TABLE desktop_sessions ADD COLUMN IF NOT EXISTS user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL",
    "ALTER TABLE desktop_sessions ADD COLUMN IF NOT EXISTS teleop_name VARCHAR(255)",
    "ALTER TABLE desktop_sessions ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'online'",
    "ALTER TABLE desktop_sessions ADD COLUMN IF NOT EXISTS last_ping TIMESTAMPTZ",
    "ALTER TABLE desktop_sessions ADD COLUMN IF NOT EXISTS app_version VARCHAR(50)",
    "ALTER TABLE desktop_sessions ADD COLUMN IF NOT EXISTS ended_at TIMESTAMPTZ",
    "ALTER TABLE desktop_sessions ADD COLUMN IF NOT EXISTS duration_seconds INTEGER",
    "ALTER TABLE desktop_sessions ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE",
    "CREATE INDEX IF NOT EXISTS ix_desktop_sessions_machine_id ON desktop_sessions(machine_id)",
    "CREATE INDEX IF NOT EXISTS ix_desktop_sessions_user_id ON desktop_sessions(user_id)",
    """
    CREATE TABLE IF NOT EXISTS desktop_heartbeats (
        id UUID PRIMARY KEY,
        machine_id VARCHAR(100) NOT NULL,
        machine_name VARCHAR(255),
        app_version VARCHAR(50),
        is_running BOOLEAN DEFAULT FALSE,
        timestamp TIMESTAMPTZ
    )
    """,
    "CREATE INDEX IF NOT EXISTS ix_desktop_heartbeats_machine_id ON desktop_heartbeats(machine_id)",
    """
    CREATE TABLE IF NOT EXISTS live_call_transcripts (
        id UUID PRIMARY KEY,
        session_id VARCHAR(100) NOT NULL,
        user_id UUID NULL REFERENCES users(id) ON DELETE CASCADE,
        chunk_index INTEGER DEFAULT 0,
        chunk_text TEXT NOT NULL,
        speaker VARCHAR(10) DEFAULT 'agent',
        confidence FLOAT,
        timestamp TIMESTAMPTZ
    )
    """,
    "CREATE INDEX IF NOT EXISTS ix_live_call_transcripts_session_id ON live_call_transcripts(session_id)",
    """
    CREATE TABLE IF NOT EXISTS desktop_fraud_rules (
        id UUID PRIMARY KEY,
        phrase VARCHAR(255) UNIQUE NOT NULL,
        description TEXT,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_by UUID NULL REFERENCES admins(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS desktop_fraud_detections (
        id UUID PRIMARY KEY,
        rule_id UUID NOT NULL REFERENCES desktop_fraud_rules(id) ON DELETE CASCADE,
        transcript_id UUID NOT NULL REFERENCES live_call_transcripts(id) ON DELETE CASCADE,
        session_id VARCHAR(100) NOT NULL,
        user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
        teleop_name VARCHAR(255),
        machine_id VARCHAR(100),
        machine_name VARCHAR(255),
        speaker VARCHAR(10) DEFAULT 'agent',
        matched_text VARCHAR(255) NOT NULL,
        chunk_text TEXT NOT NULL,
        chunk_index INTEGER DEFAULT 0,
        spoken_at TIMESTAMPTZ,
        detected_at TIMESTAMPTZ,
        CONSTRAINT uq_fraud_rule_transcript UNIQUE (rule_id, transcript_id)
    )
    """,
    "ALTER TABLE desktop_fraud_rules ADD COLUMN IF NOT EXISTS description TEXT",
    "ALTER TABLE desktop_fraud_rules ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE",
    "ALTER TABLE desktop_fraud_rules ADD COLUMN IF NOT EXISTS created_by UUID NULL REFERENCES admins(id) ON DELETE SET NULL",
    "ALTER TABLE desktop_fraud_rules ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ",
    "CREATE INDEX IF NOT EXISTS ix_desktop_fraud_detections_session_id ON desktop_fraud_detections(session_id)",
]


async def main() -> None:
    from database import engine

    async with engine.begin() as conn:
        for statement in STATEMENTS:
            await conn.execute(text(statement))

    print("OK: desktop monitoring schema is up to date.")


if __name__ == "__main__":
    asyncio.run(main())
