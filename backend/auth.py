from datetime import datetime, timedelta
from typing import Optional
import bcrypt
from jose import JWTError, jwt
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from database import get_db, Admin, User
from config import get_settings

settings = get_settings()

# ── OAuth2 schemes ────────────────────────────────────────────────────────────
oauth2_admin = OAuth2PasswordBearer(
    tokenUrl="/api/auth/admin/login",
    scheme_name="AdminBearer",
    auto_error=True,
)
oauth2_manager = OAuth2PasswordBearer(
    tokenUrl="/api/auth/manager/login",
    scheme_name="ManagerBearer",
    auto_error=True,
)
oauth2_user = OAuth2PasswordBearer(
    tokenUrl="/api/auth/user/login",
    scheme_name="UserBearer",
    auto_error=True,
)


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def get_password_hash(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    expire = datetime.utcnow() + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


# ── Admin only (role == "admin") ───────────────────────────────────────────────
async def get_current_admin(
    token: str = Depends(oauth2_admin),
    db: AsyncSession = Depends(get_db),
):
    exc = HTTPException(
        status_code=401,
        detail="Admin access required",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        email: str = payload.get("sub")
        role: str = payload.get("role")
        if email is None or role != "admin":
            raise exc
    except JWTError:
        raise exc

    result = await db.execute(select(Admin).where(Admin.email == email))
    admin = result.scalar_one_or_none()
    if admin is None or (admin.role or "admin") != "admin":
        raise exc
    return admin


# ── Manager only (role == "manager") ──────────────────────────────────────────
async def get_current_manager(
    token: str = Depends(oauth2_manager),
    db: AsyncSession = Depends(get_db),
):
    exc = HTTPException(
        status_code=401,
        detail="Manager access required",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        email: str = payload.get("sub")
        role: str = payload.get("role")
        if email is None or role != "manager":
            raise exc
    except JWTError:
        raise exc

    result = await db.execute(select(Admin).where(Admin.email == email, Admin.role == "manager"))
    manager = result.scalar_one_or_none()
    if manager is None:
        raise exc
    return manager


# ── Staff: admin OR manager ────────────────────────────────────────────────────
# Used for endpoints accessible to both roles.
# Accepts tokens from either scheme by trying both.
oauth2_staff = OAuth2PasswordBearer(
    tokenUrl="/api/auth/admin/login",
    scheme_name="StaffBearer",
    auto_error=True,
)


async def get_current_staff(
    token: str = Depends(oauth2_staff),
    db: AsyncSession = Depends(get_db),
):
    exc = HTTPException(
        status_code=401,
        detail="Staff access required",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        email: str = payload.get("sub")
        role: str = payload.get("role")
        if email is None or role not in ("admin", "manager"):
            raise exc
    except JWTError:
        raise exc

    result = await db.execute(select(Admin).where(Admin.email == email))
    staff = result.scalar_one_or_none()
    if staff is None:
        raise exc
    effective = staff.role or "admin"
    if effective != role or effective not in ("admin", "manager"):
        raise exc
    return staff


# ── User ──────────────────────────────────────────────────────────────────────
async def get_current_user(
    token: str = Depends(oauth2_user),
    db: AsyncSession = Depends(get_db),
):
    exc = HTTPException(
        status_code=401,
        detail="Invalid user credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        email: str = payload.get("sub")
        role: str = payload.get("role")
        if email is None or role != "user":
            raise exc
    except JWTError:
        raise exc

    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if user is None:
        raise exc
    return user
