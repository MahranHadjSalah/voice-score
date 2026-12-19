#!/usr/bin/env python3
"""
Create all SQLAlchemy tables in the configured database (async).

Usage (from the `backend` directory):
  python scripts/create_tables.py

Requires DATABASE_URL in environment or .env (see config.py).
"""

from __future__ import annotations

import asyncio
import os
import sys

# Ensure `backend` is on sys.path when run as `python scripts/create_tables.py`
_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)


async def main() -> None:
    from database import create_tables

    await create_tables()
    print("OK: tables created (or already existed).")


if __name__ == "__main__":
    asyncio.run(main())
