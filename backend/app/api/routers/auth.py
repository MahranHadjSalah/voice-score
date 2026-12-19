from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import create_access_token, verify_password
from database import Admin, User, get_db

from app.schemas import LoginRequest
from app.services.serializers import admin_dict, user_dict

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/admin/login")
async def admin_login(data: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Admin).where(Admin.email == data.email))
    admin = result.scalar_one_or_none()
    if admin is not None and (admin.role or "admin") != "admin":
        admin = None
    if not admin or not verify_password(data.password, admin.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token({"sub": admin.email, "role": "admin"})
    return {
        "access_token": token,
        "token_type": "bearer",
        "role": "admin",
        "user": admin_dict(admin),
    }


@router.post("/manager/login")
async def manager_login(data: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Admin).where(Admin.email == data.email, Admin.role == "manager")
    )
    manager = result.scalar_one_or_none()
    if not manager or not verify_password(data.password, manager.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token({"sub": manager.email, "role": "manager"})
    return {
        "access_token": token,
        "token_type": "bearer",
        "role": "manager",
        "user": admin_dict(manager),
    }


@router.post("/user/login")
async def user_login(data: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == data.email))
    user = result.scalar_one_or_none()
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token({"sub": user.email, "role": "user"})
    return {
        "access_token": token,
        "token_type": "bearer",
        "role": "user",
        "user": user_dict(user),
    }


@router.post("/teleoperateur/login")
async def teleoperateur_login(data: LoginRequest, db: AsyncSession = Depends(get_db)):
    """Login for téléopérateur accounts (User.role == 'teleoperateur')."""
    result = await db.execute(select(User).where(User.email == data.email))
    user = result.scalar_one_or_none()
    if not user or (user.role or "").strip().lower() != "teleoperateur":
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token({"sub": user.email, "role": "user"})
    return {
        "access_token": token,
        "token_type": "bearer",
        "role": "user",
        "user": user_dict(user),
    }
