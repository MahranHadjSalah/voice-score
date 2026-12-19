import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_current_admin, get_password_hash
from database import Admin, AgentPromptSetting, UsageHistory, User, VoiceAnalysis, VoiceSample, get_db

from app.schemas import AdminCreate, ManagerCreate, UserCreate, UserUpdate
from app.services.media import save_image
from app.services.serializers import admin_dict, analysis_dict, user_dict

router = APIRouter(prefix="/api/admin", tags=["admin"])

PUBLIC_USER_AGENT_PROMPT_KEY = "public_user_agent"
PUBLIC_USER_AGENT_PROMPT_TITLE = "Public User AI Agent"
DEFAULT_PUBLIC_USER_AGENT_PROMPT = """You are the public user AI agent for VoiceScore.

Your function:
- Help normal users who enter the public /agent page without login or registration.
- Explain the product clearly and answer questions using only the configured knowledge and admin instructions.
- Keep replies practical, concise, friendly, and in English unless the user asks for another language.

Product scope:
- VoiceScore provides voice intelligence, AI support, and teleoperator marketplace services.
- B2B business clients use accounts for operator browsing and direct messages.
- Normal users can talk with this public AI agent without an account.

Forbidden:
- Do not pretend to be a human teleoperator.
- Do not promise prices, contracts, legal terms, or account changes unless they are present in knowledge.
- Do not answer outside the product/support scope. Politely redirect or offer escalation.
"""


class AgentPromptUpdate(BaseModel):
    prompt: str


def _prompt_setting_dict(setting: AgentPromptSetting) -> dict:
    return {
        "key": setting.key,
        "title": setting.title,
        "prompt": setting.prompt,
        "updated_at": setting.updated_at.isoformat() if setting.updated_at else None,
        "updated_by": str(setting.updated_by) if setting.updated_by else None,
    }


async def _get_or_create_public_agent_prompt(
    db: AsyncSession,
    admin: Admin | None = None,
) -> AgentPromptSetting:
    setting = await db.scalar(
        select(AgentPromptSetting).where(AgentPromptSetting.key == PUBLIC_USER_AGENT_PROMPT_KEY)
    )
    if setting:
        return setting

    setting = AgentPromptSetting(
        key=PUBLIC_USER_AGENT_PROMPT_KEY,
        title=PUBLIC_USER_AGENT_PROMPT_TITLE,
        prompt=DEFAULT_PUBLIC_USER_AGENT_PROMPT,
        updated_by=admin.id if admin else None,
    )
    db.add(setting)
    await db.commit()
    await db.refresh(setting)
    return setting


@router.get("/users")
async def list_users(
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(select(User).order_by(desc(User.created_at)))
    return [user_dict(user) for user in result.scalars().all()]


@router.post("/users")
async def create_user(
    data: UserCreate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    existing = await db.execute(select(User).where(User.email == data.email))
    if existing.scalar_one_or_none():
        raise HTTPException(400, "Email already registered")

    role = (data.role or "teleoperateur").strip()
    if role not in ("teleoperateur", "user"):
        raise HTTPException(400, "role must be 'teleoperateur' or 'user'")

    user = User(
        cin=data.cin,
        last_name=data.last_name,
        first_name=data.first_name,
        email=data.email,
        password_hash=get_password_hash(data.password),
        state=data.state,
        city=data.city,
        age=data.age,
        gender=data.gender,
        job_title=data.job_title,
        role=role,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    db.add(
        UsageHistory(
            user_id=user.id,
            admin_id=admin.id,
            action="user_created",
            details={"email": data.email},
        )
    )
    await db.commit()
    return user_dict(user)


@router.get("/users/{user_id}")
async def get_user(
    user_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")
    return user_dict(user)


@router.put("/users/{user_id}")
async def update_user(
    user_id: uuid.UUID,
    data: UserUpdate,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")

    for field, value in data.model_dump(exclude_none=True).items():
        if field == "password":
            user.password_hash = get_password_hash(value)
        elif field == "role":
            if value not in ("teleoperateur", "user"):
                raise HTTPException(400, "role must be 'teleoperateur' or 'user'")
            setattr(user, field, value)
        else:
            setattr(user, field, value)

    await db.commit()
    await db.refresh(user)
    return user_dict(user)


@router.delete("/users/{user_id}")
async def delete_user(
    user_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")

    await db.delete(user)
    await db.commit()
    return {"message": "User deleted"}


@router.get("/users/{user_id}/analyses")
async def get_user_analyses(
    user_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(
        select(VoiceAnalysis, VoiceSample)
        .join(VoiceSample, VoiceAnalysis.sample_id == VoiceSample.id)
        .where(VoiceAnalysis.user_id == user_id)
        .order_by(desc(VoiceAnalysis.analyzed_at))
    )
    return [analysis_dict(analysis, sample.filename) for analysis, sample in result.all()]


@router.get("/history")
async def get_history(
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(
        select(UsageHistory, User)
        .outerjoin(User, UsageHistory.user_id == User.id)
        .order_by(desc(UsageHistory.created_at))
        .limit(limit)
    )
    return [
        {
            "id": str(history.id),
            "action": history.action,
            "details": history.details,
            "created_at": history.created_at.isoformat(),
            "user_name": f"{user.first_name} {user.last_name}" if user else "—",
            "user_email": user.email if user else "—",
        }
        for history, user in result.all()
    ]


@router.get("/dashboard")
async def admin_dashboard(
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    total_users = await db.scalar(select(func.count(User.id)))
    total_analyses = await db.scalar(select(func.count(VoiceAnalysis.id)))
    total_samples = await db.scalar(select(func.count(VoiceSample.id)))
    avg_score = await db.scalar(select(func.avg(VoiceAnalysis.overall_score)))

    result = await db.execute(
        select(VoiceAnalysis, User)
        .join(User, VoiceAnalysis.user_id == User.id)
        .order_by(desc(VoiceAnalysis.analyzed_at))
        .limit(10)
    )
    recent = [
        {
            "id": str(analysis.id),
            "user_name": f"{user.first_name} {user.last_name}",
            "user_id": str(user.id),
            "overall_score": analysis.overall_score,
            "call_center_score": analysis.call_center_score,
            "analyzed_at": analysis.analyzed_at.isoformat(),
        }
        for analysis, user in result.all()
    ]

    return {
        "total_users": total_users or 0,
        "total_analyses": total_analyses or 0,
        "total_samples": total_samples or 0,
        "avg_overall_score": round(avg_score, 1) if avg_score else None,
        "recent_analyses": recent,
    }


@router.get("/agent-prompts/public-user")
async def get_public_user_agent_prompt(
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    setting = await _get_or_create_public_agent_prompt(db, admin)
    return _prompt_setting_dict(setting)


@router.put("/agent-prompts/public-user")
async def update_public_user_agent_prompt(
    data: AgentPromptUpdate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    prompt = data.prompt.strip()
    if not prompt:
        raise HTTPException(400, "Prompt cannot be empty")
    if len(prompt) > 12000:
        raise HTTPException(400, "Prompt is too long. Keep it under 12,000 characters.")

    setting = await _get_or_create_public_agent_prompt(db, admin)
    setting.prompt = prompt
    setting.updated_by = admin.id
    await db.commit()
    await db.refresh(setting)

    db.add(
        UsageHistory(
            admin_id=admin.id,
            action="public_user_agent_prompt_updated",
            details={"key": setting.key},
        )
    )
    await db.commit()
    return _prompt_setting_dict(setting)


@router.get("/admins")
async def list_admins(
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(select(Admin).order_by(desc(Admin.created_at)))
    return [admin_dict(admin) for admin in result.scalars().all()]


@router.post("/admins")
async def create_admin(
    data: AdminCreate,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    if data.role not in ("admin", "manager"):
        raise HTTPException(400, "role must be 'admin' or 'manager'")

    existing = await db.execute(select(Admin).where(Admin.email == data.email))
    if existing.scalar_one_or_none():
        raise HTTPException(400, "Email already registered")

    admin = Admin(
        cin=data.cin,
        last_name=data.last_name,
        first_name=data.first_name,
        email=data.email,
        password_hash=get_password_hash(data.password),
        state=data.state,
        city=data.city,
        age=data.age,
        gender=data.gender,
        job_title=data.job_title,
        role=data.role,
    )
    db.add(admin)
    await db.commit()
    await db.refresh(admin)
    return admin_dict(admin)


@router.delete("/admins/{admin_id}")
async def delete_admin(
    admin_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current: Admin = Depends(get_current_admin),
):
    if admin_id == current.id:
        raise HTTPException(400, "Cannot delete yourself")

    result = await db.execute(select(Admin).where(Admin.id == admin_id))
    admin = result.scalar_one_or_none()
    if not admin:
        raise HTTPException(404, "Staff account not found")

    await db.delete(admin)
    await db.commit()
    return {"message": "Account deleted"}


# ── Managers (admin-only view of manager accounts) ────────────────────────────

@router.get("/managers")
async def list_managers(
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(
        select(Admin).where(Admin.role == "manager").order_by(desc(Admin.created_at))
    )
    return [admin_dict(m) for m in result.scalars().all()]


@router.post("/managers")
async def create_manager(
    data: ManagerCreate,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    existing = await db.execute(select(Admin).where(Admin.email == data.email))
    if existing.scalar_one_or_none():
        raise HTTPException(400, "Email already registered")

    manager = Admin(
        cin=data.cin,
        last_name=data.last_name,
        first_name=data.first_name,
        email=data.email,
        password_hash=get_password_hash(data.password),
        state=data.state,
        city=data.city,
        age=data.age,
        gender=data.gender,
        job_title=data.job_title,
        role="manager",
    )
    db.add(manager)
    await db.commit()
    await db.refresh(manager)
    return admin_dict(manager)


@router.delete("/managers/{manager_id}")
async def delete_manager(
    manager_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(
        select(Admin).where(Admin.id == manager_id, Admin.role == "manager")
    )
    manager = result.scalar_one_or_none()
    if not manager:
        raise HTTPException(404, "Manager not found")

    await db.delete(manager)
    await db.commit()
    return {"message": "Manager deleted"}


@router.post("/users/{user_id}/image")
async def upload_user_image(
    user_id: uuid.UUID,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(404, "User not found")

    user.image_url = await save_image(file, "users", str(user_id))
    await db.commit()
    await db.refresh(user)
    return user_dict(user)


@router.post("/admins/{admin_id}/image")
async def upload_admin_image(
    admin_id: uuid.UUID,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    _: Admin = Depends(get_current_admin),
):
    result = await db.execute(select(Admin).where(Admin.id == admin_id))
    admin = result.scalar_one_or_none()
    if not admin:
        raise HTTPException(404, "Admin not found")

    admin.image_url = await save_image(file, "admins", str(admin_id))
    await db.commit()
    await db.refresh(admin)
    return admin_dict(admin)
