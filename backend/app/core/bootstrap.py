from contextlib import asynccontextmanager

from fastapi import FastAPI
from sqlalchemy import select

from auth import get_password_hash
from database import Admin, create_tables, get_db

from app.services.coaching import seed_coaching_exercises


@asynccontextmanager
async def lifespan(_: FastAPI):
    await create_tables()
    async for db in get_db():
        await seed_coaching_exercises(db)
        result = await db.execute(select(Admin).where(Admin.email == "admin@voicescoring.com"))
        if not result.scalar_one_or_none():
            db.add(
                Admin(
                    cin="ADMIN001",
                    last_name="Admin",
                    first_name="Super",
                    email="admin@voicescoring.com",
                    job_title="System Administrator",
                    password_hash=get_password_hash("admin123"),
                    role="admin",
                )
            )
            await db.commit()
        mgr = await db.execute(select(Admin).where(Admin.email == "manager@voicescoring.com"))
        if not mgr.scalar_one_or_none():
            db.add(
                Admin(
                    cin="MGR001",
                    last_name="Manager",
                    first_name="Ops",
                    email="manager@voicescoring.com",
                    job_title="Operations Manager",
                    password_hash=get_password_hash("manager123"),
                    role="manager",
                )
            )
            await db.commit()
        break
    yield
