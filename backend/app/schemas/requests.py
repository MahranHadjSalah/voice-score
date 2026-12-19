import uuid
from typing import Optional

from pydantic import BaseModel


class LoginRequest(BaseModel):
    email: str
    password: str


class UserCreate(BaseModel):
    cin: str
    last_name: str
    first_name: str
    email: str
    password: str
    state: Optional[str] = None
    city: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    job_title: Optional[str] = None
    # "teleoperateur" (voice + coaching + agent) | "user" (agent-only)
    role: Optional[str] = "teleoperateur"


class UserUpdate(BaseModel):
    cin: Optional[str] = None
    last_name: Optional[str] = None
    first_name: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    state: Optional[str] = None
    city: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    job_title: Optional[str] = None
    role: Optional[str] = None


class AdminCreate(BaseModel):
    cin: str
    last_name: str
    first_name: str
    email: str
    password: str
    state: Optional[str] = None
    city: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    job_title: Optional[str] = None
    role: str = "admin"   # "admin" | "manager"


class ManagerCreate(BaseModel):
    cin: str
    last_name: str
    first_name: str
    email: str
    password: str
    state: Optional[str] = None
    city: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    job_title: Optional[str] = None


class ProfileCreate(BaseModel):
    name: str
    description: Optional[str] = None


class CoachingCompleteRequest(BaseModel):
    score: Optional[float] = None
    notes: Optional[str] = None
    source_analysis_id: Optional[uuid.UUID] = None


class FeedbackCreate(BaseModel):
    rating: int          # 1–5
    comment: Optional[str] = None
    chat_msg_id: Optional[uuid.UUID] = None
