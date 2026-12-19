"""
database.py — SQLAlchemy async models for VoiceScore
"""

from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase, relationship
from sqlalchemy import (
    Column, String, Integer, Float, Text, DateTime, Date,
    ForeignKey, JSON, Boolean, UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID
from datetime import datetime, timezone
import uuid

from config import get_settings

settings = get_settings()

engine = create_async_engine(settings.DATABASE_URL, echo=False)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


def _now():
    """UTC-aware now — compatible with Python 3.12+ (avoids deprecated utcnow)."""
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


# ── Users ──────────────────────────────────────────────────────────────────────

class User(Base):
    __tablename__ = "users"

    id            = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    cin           = Column(String(20), unique=True, nullable=False)
    last_name     = Column(String(100), nullable=False)
    first_name    = Column(String(100), nullable=False)
    state         = Column(String(100))
    city          = Column(String(100))
    email         = Column(String(255), unique=True, nullable=False)
    password_hash = Column(Text, nullable=False)
    age           = Column(Integer)
    gender        = Column(String(20))
    job_title     = Column(String(150))
    image_url     = Column(Text)
    start_date    = Column(Date)
    # role: "teleoperateur" (voice analysis + coaching + agent) | "user" (agent only)
    role          = Column(String(30), nullable=False, default="teleoperateur")
    created_at    = Column(DateTime(timezone=True), default=_now)

    samples   = relationship("VoiceSample",   back_populates="user", cascade="all, delete")
    analyses  = relationship("VoiceAnalysis", back_populates="user", cascade="all, delete")
    profiles  = relationship("VoiceProfile",  back_populates="user", cascade="all, delete")
    coaching_progress = relationship(
        "UserCoachingProgress", back_populates="user", cascade="all, delete"
    )
    coaching_sessions = relationship(
        "CoachingSession", back_populates="user", cascade="all, delete"
    )


class Admin(Base):
    __tablename__ = "admins"

    id            = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    cin           = Column(String(20), unique=True, nullable=False)
    last_name     = Column(String(100), nullable=False)
    first_name    = Column(String(100), nullable=False)
    state         = Column(String(100))
    city          = Column(String(100))
    email         = Column(String(255), unique=True, nullable=False)
    age           = Column(Integer)
    gender        = Column(String(20))
    job_title     = Column(String(150))
    image_url     = Column(Text)
    start_date    = Column(Date)
    password_hash = Column(Text, nullable=False)
    # role: "admin" (full access) | "manager" (knowledge + feedback + agent)
    role          = Column(String(20), nullable=False, default="admin")
    created_at    = Column(DateTime(timezone=True), default=_now)


# ── Voice Profiles ─────────────────────────────────────────────────────────────

class VoiceProfile(Base):
    __tablename__ = "voice_profiles"

    id          = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id     = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"))
    name        = Column(String(150), nullable=False)
    description = Column(Text)
    created_at  = Column(DateTime(timezone=True), default=_now)
    updated_at  = Column(DateTime(timezone=True), default=_now, onupdate=_now)

    user    = relationship("User",        back_populates="profiles")
    samples = relationship("VoiceSample", back_populates="profile")


# ── Voice Samples ──────────────────────────────────────────────────────────────

class VoiceSample(Base):
    __tablename__ = "voice_samples"

    id               = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id          = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"))
    profile_id       = Column(UUID(as_uuid=True), ForeignKey("voice_profiles.id", ondelete="SET NULL"), nullable=True)
    filename         = Column(String(255), nullable=False)
    file_path        = Column(Text, nullable=False)
    file_size        = Column(Integer)          # bytes
    duration_seconds = Column(Float)
    sample_rate      = Column(Integer)
    uploaded_at      = Column(DateTime(timezone=True), default=_now)

    user     = relationship("User",         back_populates="samples")
    profile  = relationship("VoiceProfile", back_populates="samples")
    analysis = relationship("VoiceAnalysis", back_populates="sample", uselist=False)


# ── Voice Analyses ─────────────────────────────────────────────────────────────

class VoiceAnalysis(Base):
    """
    One analysis result per VoiceSample.

    Columns map 1-to-1 with the keys returned by VoiceAnalyzer._extract_features()
    (after excluding: audio_duration, total_word_count, avg_pause_duration, energy_level).
    Word timestamps and stop times are stored inside recommendations JSON.
    """
    __tablename__ = "voice_analyses"

    id                 = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sample_id          = Column(UUID(as_uuid=True), ForeignKey("voice_samples.id", ondelete="CASCADE"))
    user_id            = Column(UUID(as_uuid=True), ForeignKey("users.id",   ondelete="CASCADE"))

    # ── Transcription & emotion ────────────────────────────────────────────────
    transcription      = Column(Text)
    emotion            = Column(String(100))
    emotion_confidence = Column(Float)

    # ── Speech metrics ─────────────────────────────────────────────────────────
    word_count         = Column(Integer)
    speech_rate        = Column(Float)          # wpm
    pause_count        = Column(Integer)
    hesitation_count   = Column(Integer)

    # ── Pitch ──────────────────────────────────────────────────────────────────
    pitch_mean         = Column(Float)          # Hz
    pitch_stability    = Column(Float)          # 0–100
    pitch_variation    = Column(Float)          # std Hz

    # ── Spectral ───────────────────────────────────────────────────────────────
    spectral_clarity   = Column(Float)          # 0–100
    sibilance_level    = Column(Float)          # % energy 6–10 kHz

    # ── Volume ─────────────────────────────────────────────────────────────────
    average_volume     = Column(Float)          # dBFS
    energy_level       = Column(Float)          # raw RMS  ← was missing in original
    dynamic_range      = Column(Float)          # dB

    # ── Accent / regularity ────────────────────────────────────────────────────
    accent_score       = Column(Float)          # 0–100
    speech_regularity  = Column(Float)          # 0–100

    # ── Quality scores ─────────────────────────────────────────────────────────
    overall_score      = Column(Float)
    clarity_score      = Column(Float)
    pace_score         = Column(Float)
    emotion_score      = Column(Float)
    fatigue_score      = Column(Float)
    neutrality_score   = Column(Float)
    call_center_score  = Column(Float)

    # ── JSON blobs ─────────────────────────────────────────────────────────────
    # recommendations: { items, words, stop_times, all_emotions }
    recommendations    = Column(JSON)
    dsp_config         = Column(JSON)

    analyzed_at        = Column(DateTime(timezone=True), default=_now)

    sample = relationship("VoiceSample",  back_populates="analysis")
    user   = relationship("User",         back_populates="analyses")
    coaching_sessions = relationship("CoachingSession", back_populates="analysis")


class CoachingExercise(Base):
    __tablename__ = "coaching_exercises"

    id               = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug             = Column(String(100), unique=True, nullable=False)
    title            = Column(String(150), nullable=False)
    subtitle         = Column(String(150))
    description      = Column(Text, nullable=False)
    category         = Column(String(50), nullable=False)
    difficulty       = Column(String(20), nullable=False, default="easy")
    duration_minutes = Column(Integer, nullable=False, default=5)
    xp_reward        = Column(Integer, nullable=False, default=20)
    icon             = Column(String(50), nullable=False, default="Mic")
    color            = Column(String(20), nullable=False, default="teal")
    focus_metric     = Column(String(50), nullable=False)
    sort_order       = Column(Integer, nullable=False, default=0)
    is_active        = Column(Boolean, nullable=False, default=True)
    instructions     = Column(JSON, nullable=False, default=list)
    tips             = Column(JSON, nullable=False, default=list)
    success_criteria = Column(JSON, nullable=False, default=dict)
    created_at       = Column(DateTime(timezone=True), default=_now)

    progress = relationship(
        "UserCoachingProgress", back_populates="exercise", cascade="all, delete"
    )
    sessions = relationship(
        "CoachingSession", back_populates="exercise", cascade="all, delete"
    )


class UserCoachingProgress(Base):
    __tablename__ = "user_coaching_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "exercise_id", name="uq_user_exercise_progress"),
    )

    id                = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id           = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"))
    exercise_id       = Column(
        UUID(as_uuid=True), ForeignKey("coaching_exercises.id", ondelete="CASCADE")
    )
    status            = Column(String(20), nullable=False, default="available")
    times_started     = Column(Integer, nullable=False, default=0)
    times_completed   = Column(Integer, nullable=False, default=0)
    best_score        = Column(Float)
    total_xp_earned   = Column(Integer, nullable=False, default=0)
    current_streak    = Column(Integer, nullable=False, default=0)
    unlocked_at       = Column(DateTime(timezone=True), default=_now)
    last_started_at   = Column(DateTime(timezone=True))
    last_completed_at = Column(DateTime(timezone=True))
    created_at        = Column(DateTime(timezone=True), default=_now)
    updated_at        = Column(DateTime(timezone=True), default=_now, onupdate=_now)

    user = relationship("User", back_populates="coaching_progress")
    exercise = relationship("CoachingExercise", back_populates="progress")


class CoachingSession(Base):
    __tablename__ = "coaching_sessions"

    id            = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id       = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"))
    exercise_id   = Column(
        UUID(as_uuid=True), ForeignKey("coaching_exercises.id", ondelete="CASCADE")
    )
    analysis_id   = Column(
        UUID(as_uuid=True), ForeignKey("voice_analyses.id", ondelete="SET NULL"), nullable=True
    )
    score         = Column(Float)
    xp_earned     = Column(Integer, nullable=False, default=0)
    notes         = Column(Text)
    feedback      = Column(JSON, nullable=False, default=dict)
    completed_at  = Column(DateTime(timezone=True), default=_now)

    user = relationship("User", back_populates="coaching_sessions")
    exercise = relationship("CoachingExercise", back_populates="sessions")
    analysis = relationship("VoiceAnalysis", back_populates="coaching_sessions")


# ── Staff Voice (admin / manager personal analysis) ───────────────────────────

class StaffVoiceSample(Base):
    """
    Voice sample uploaded by an admin or manager for personal analysis.
    Separate from user VoiceSamples so existing tables stay untouched.
    """
    __tablename__ = "staff_voice_samples"

    id               = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    staff_id         = Column(UUID(as_uuid=True), ForeignKey("admins.id", ondelete="CASCADE"))
    filename         = Column(String(255), nullable=False)
    file_path        = Column(Text, nullable=False)
    file_size        = Column(Integer)
    duration_seconds = Column(Float)
    sample_rate      = Column(Integer)
    uploaded_at      = Column(DateTime(timezone=True), default=_now)

    analysis = relationship("StaffVoiceAnalysis", back_populates="sample", uselist=False)


class StaffVoiceAnalysis(Base):
    """
    Analysis result for a StaffVoiceSample — same fields as VoiceAnalysis.
    """
    __tablename__ = "staff_voice_analyses"

    id                 = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sample_id          = Column(UUID(as_uuid=True), ForeignKey("staff_voice_samples.id", ondelete="CASCADE"))
    staff_id           = Column(UUID(as_uuid=True), ForeignKey("admins.id", ondelete="CASCADE"))

    transcription      = Column(Text)
    emotion            = Column(String(100))
    emotion_confidence = Column(Float)

    word_count         = Column(Integer)
    speech_rate        = Column(Float)
    pause_count        = Column(Integer)
    hesitation_count   = Column(Integer)

    pitch_mean         = Column(Float)
    pitch_stability    = Column(Float)
    pitch_variation    = Column(Float)

    spectral_clarity   = Column(Float)
    sibilance_level    = Column(Float)

    average_volume     = Column(Float)
    energy_level       = Column(Float)
    dynamic_range      = Column(Float)

    accent_score       = Column(Float)
    speech_regularity  = Column(Float)

    overall_score      = Column(Float)
    clarity_score      = Column(Float)
    pace_score         = Column(Float)
    emotion_score      = Column(Float)
    fatigue_score      = Column(Float)
    neutrality_score   = Column(Float)
    call_center_score  = Column(Float)

    recommendations    = Column(JSON)
    dsp_config         = Column(JSON)

    analyzed_at        = Column(DateTime(timezone=True), default=_now)

    sample = relationship("StaffVoiceSample", back_populates="analysis")


# ── Knowledge Base (RAG) ──────────────────────────────────────────────────────

class KnowledgeDocument(Base):
    """
    Represents one upload batch (file, paste, or manual session).
    """
    __tablename__ = "knowledge_documents"

    id          = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    admin_id    = Column(UUID(as_uuid=True), ForeignKey("admins.id", ondelete="SET NULL"), nullable=True)
    title       = Column(String(255), nullable=False)
    # excel | csv | pdf | json | paste | manual | file
    source_type = Column(String(20), nullable=False)
    filename    = Column(String(255))
    # qa = problem/solution tickets; general = prose / reference knowledge
    knowledge_kind = Column(String(20), nullable=False, default="qa")
    entry_count = Column(Integer, nullable=False, default=0)
    created_at  = Column(DateTime(timezone=True), default=_now)

    chunks = relationship("KnowledgeChunk", back_populates="document", cascade="all, delete")


class KnowledgeChunk(Base):
    """
    One retrievable unit: Q&A pair (chunk_kind=qa) or general knowledge segment (general).
    Embedding is computed from problem + solution concatenated.
    """
    __tablename__ = "knowledge_chunks"

    id          = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id = Column(UUID(as_uuid=True), ForeignKey("knowledge_documents.id", ondelete="CASCADE"))
    chunk_kind  = Column(String(20), nullable=False, default="qa")  # qa | general
    problem     = Column(Text, nullable=False)
    solution    = Column(Text, nullable=False)
    embedding   = Column(JSON)   # list[float] — null until embedded
    created_at  = Column(DateTime(timezone=True), default=_now)

    document = relationship("KnowledgeDocument", back_populates="chunks")


class KnowledgeTicket(Base):
    __tablename__ = "knowledge_tickets"

    id                    = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id               = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    client_id             = Column(UUID(as_uuid=True), ForeignKey("client_profiles.id", ondelete="CASCADE"), nullable=True)
    manager_id            = Column(UUID(as_uuid=True), ForeignKey("admins.id", ondelete="SET NULL"), nullable=True)
    assigned_engineer_id  = Column(UUID(as_uuid=True), ForeignKey("users.id",  ondelete="SET NULL"), nullable=True)
    knowledge_document_id = Column(
        UUID(as_uuid=True), ForeignKey("knowledge_documents.id", ondelete="SET NULL"), nullable=True
    )
    # status: open | assigned | in_progress | solved | escalated | closed
    status                = Column(String(20), nullable=False, default="open")
    priority              = Column(String(10), nullable=False, default="medium")  # low|medium|high
    title                 = Column(String(255), nullable=False)
    problem               = Column(Text, nullable=False)
    details               = Column(Text)
    conversation_excerpt  = Column(JSON)
    last_agent_reply      = Column(Text)
    last_sources          = Column(JSON)
    resolution_solution   = Column(Text)
    resolution_notes      = Column(Text)
    engineer_notes        = Column(Text)   # engineer's working notes / escalation reason
    created_at            = Column(DateTime(timezone=True), default=_now)
    updated_at            = Column(DateTime(timezone=True), default=_now, onupdate=_now)
    resolved_at           = Column(DateTime(timezone=True))
    escalated_at          = Column(DateTime(timezone=True))

    user              = relationship("User",              foreign_keys=[user_id])
    client            = relationship("ClientProfile",     foreign_keys=[client_id])
    manager           = relationship("Admin",             foreign_keys=[manager_id])
    assigned_engineer = relationship("User",              foreign_keys=[assigned_engineer_id])
    knowledge_document = relationship("KnowledgeDocument")


# ── User Feedback ─────────────────────────────────────────────────────────────

class UserFeedback(Base):
    """
    Feedback a user submits after (or during) an agent chat session.
    """
    __tablename__ = "user_feedback"

    id         = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id    = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"))
    # optional link to the assistant message being rated
    chat_msg_id = Column(UUID(as_uuid=True), ForeignKey("agent_chat_sessions.id", ondelete="SET NULL"), nullable=True)
    rating     = Column(Integer, nullable=False)   # 1–5
    comment    = Column(Text)
    created_at = Column(DateTime(timezone=True), default=_now)

    user = relationship("User")


# ── Chat Sessions ──────────────────────────────────────────────────────────────

class AgentChatSession(Base):
    """
    Persists individual messages from the AI agent chat.
    """
    __tablename__ = "agent_chat_sessions"

    id         = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id    = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"))
    role       = Column(String(20), nullable=False)   # "user" | "assistant"
    content    = Column(Text, nullable=False)
    sources    = Column(JSON)                          # matched chunks used as context
    created_at = Column(DateTime(timezone=True), default=_now)

    user = relationship("User")


# ── Téléopérateur Service Listings (marketplace) ─────────────────────────────

class TeleopServiceListing(Base):
    """
    Manager-controlled availability & profile for a téléopérateur shown in the
    public marketplace.  One row per téléopérateur.
    """
    __tablename__ = "teleop_service_listings"

    id              = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id         = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    is_available    = Column(Boolean, nullable=False, default=False)
    hourly_rate     = Column(Float)
    currency        = Column(String(10), default="MAD")
    bio             = Column(Text)
    specializations = Column(JSON, default=list)   # ["support", "billing", …]
    languages       = Column(JSON, default=list)   # ["French", "Arabic", …]
    rating          = Column(Float)                # cached avg from interactions
    total_sessions  = Column(Integer, default=0)
    set_by_admin_id = Column(UUID(as_uuid=True), ForeignKey("admins.id", ondelete="SET NULL"), nullable=True)
    updated_at      = Column(DateTime(timezone=True), default=_now, onupdate=_now)

    user     = relationship("User",  foreign_keys=[user_id])
    set_by   = relationship("Admin", foreign_keys=[set_by_admin_id])


# ── Client Profiles (marketplace visitors) ───────────────────────────────────

class ClientProfile(Base):
    """
    External client / visitor account.  Separate from the teleoperateur User table.
    """
    __tablename__ = "client_profiles"

    id            = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name          = Column(String(150), nullable=False)
    email         = Column(String(255), unique=True, nullable=False)
    password_hash = Column(Text, nullable=False)
    company       = Column(String(150))
    phone         = Column(String(30))
    created_at    = Column(DateTime(timezone=True), default=_now)

    messages = relationship("ClientDirectMessage", back_populates="client", cascade="all, delete")
    agent_sessions = relationship("ClientAgentSession", back_populates="client", cascade="all, delete")


# ── Client ↔ Téléopérateur Direct Messages ────────────────────────────────────

class ClientDirectMessage(Base):
    """
    A single message in a DM thread between a client and a téléopérateur.
    """
    __tablename__ = "client_direct_messages"

    id        = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    client_id = Column(UUID(as_uuid=True), ForeignKey("client_profiles.id", ondelete="CASCADE"))
    teleop_id = Column(UUID(as_uuid=True), ForeignKey("users.id",          ondelete="CASCADE"))
    role      = Column(String(20), nullable=False)   # "client" | "teleop"
    content   = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_now)

    client = relationship("ClientProfile", back_populates="messages")
    teleop = relationship("User")


# ── Client AI-Agent Sessions ──────────────────────────────────────────────────

class ClientAgentSession(Base):
    """
    One message in a public client ↔ AI-agent conversation.
    session_key groups all messages of the same conversation.
    coaching_rating is populated asynchronously by the AI-coach evaluator.
    """
    __tablename__ = "client_agent_sessions"

    id              = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    client_id       = Column(UUID(as_uuid=True), ForeignKey("client_profiles.id", ondelete="SET NULL"), nullable=True)
    session_key     = Column(String(64), nullable=False, index=True)   # random UUID string
    role            = Column(String(20), nullable=False)               # "client" | "assistant"
    content         = Column(Text, nullable=False)
    sources         = Column(JSON)
    # AI-coach evaluation of this assistant turn (null for client messages)
    coaching_rating = Column(JSON)
    created_at      = Column(DateTime(timezone=True), default=_now)

    client = relationship("ClientProfile", back_populates="agent_sessions")


# ── AI-Coach Interaction Ratings ──────────────────────────────────────────────

class AgentInteractionRating(Base):
    """
    AI-coach evaluation of a complete agent conversation session.
    Covers both téléopérateur–agent sessions and client–agent sessions.
    Used to generate fine-tuning labels.
    """
    __tablename__ = "agent_interaction_ratings"

    id            = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    # which session this covers
    session_key   = Column(String(64), nullable=False, index=True)
    session_type  = Column(String(20), nullable=False)  # "teleop" | "client"
    # FK to user or client — only one is set
    user_id       = Column(UUID(as_uuid=True), ForeignKey("users.id",           ondelete="SET NULL"), nullable=True)
    client_id     = Column(UUID(as_uuid=True), ForeignKey("client_profiles.id", ondelete="SET NULL"), nullable=True)
    # Scores from AI coach (0–100 each)
    overall_score    = Column(Float)
    clarity_score    = Column(Float)
    empathy_score    = Column(Float)
    resolution_score = Column(Float)
    professionalism  = Column(Float)
    # Full evaluation JSON: { scores, strengths, improvements, summary }
    evaluation    = Column(JSON)
    # Raw transcript snapshot used for evaluation
    transcript    = Column(JSON)
    created_at    = Column(DateTime(timezone=True), default=_now)

    user   = relationship("User",          foreign_keys=[user_id])
    client = relationship("ClientProfile", foreign_keys=[client_id])


# ── Usage History ──────────────────────────────────────────────────────────────

class UsageHistory(Base):
    __tablename__ = "usage_history"

    id         = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id    = Column(UUID(as_uuid=True), ForeignKey("users.id",   ondelete="CASCADE"), nullable=True)
    admin_id   = Column(UUID(as_uuid=True), ForeignKey("admins.id",  ondelete="SET NULL"), nullable=True)
    action     = Column(String(100), nullable=False)
    details    = Column(JSON)
    created_at = Column(DateTime(timezone=True), default=_now)


class AgentPromptSetting(Base):
    __tablename__ = "agent_prompt_settings"

    id         = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    key        = Column(String(80), unique=True, nullable=False)
    title      = Column(String(150), nullable=False)
    prompt     = Column(Text, nullable=False, default="")
    updated_by = Column(UUID(as_uuid=True), ForeignKey("admins.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_now)
    updated_at = Column(DateTime(timezone=True), default=_now, onupdate=_now)

    admin = relationship("Admin", foreign_keys=[updated_by])


# ── DB helpers ─────────────────────────────────────────────────────────────────

class DesktopSession(Base):
    __tablename__ = "desktop_sessions"

    id               = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    machine_id       = Column(String(100), nullable=False, index=True)
    machine_name     = Column(String(255))
    session_id       = Column(String(100), unique=True, nullable=False)
    app_version      = Column(String(50))
    started_at       = Column(DateTime(timezone=True), default=_now)
    ended_at         = Column(DateTime(timezone=True))
    duration_seconds = Column(Integer)
    is_active        = Column(Boolean, default=True)
    user_id          = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    teleop_name      = Column(String(255), nullable=True)
    status           = Column(String(20), default="online")   # online | in_call | analyzing | away
    last_ping        = Column(DateTime(timezone=True), default=_now)
    user             = relationship("User", foreign_keys=[user_id])


class DesktopHeartbeat(Base):
    __tablename__ = "desktop_heartbeats"

    id               = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    machine_id       = Column(String(100), nullable=False, index=True)
    machine_name     = Column(String(255))
    app_version      = Column(String(50))
    is_running       = Column(Boolean, default=False)
    timestamp        = Column(DateTime(timezone=True), default=_now)


class LiveCallTranscript(Base):
    __tablename__ = "live_call_transcripts"

    id          = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id  = Column(String(100), nullable=False, index=True)
    user_id     = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    chunk_index = Column(Integer, default=0)
    chunk_text  = Column(Text, nullable=False)
    speaker     = Column(String(10), default="agent")   # agent | client
    confidence  = Column(Float, nullable=True)
    timestamp   = Column(DateTime(timezone=True), default=_now)


class DesktopFraudRule(Base):
    __tablename__ = "desktop_fraud_rules"

    id          = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    phrase      = Column(String(255), unique=True, nullable=False)
    description = Column(Text)
    is_active   = Column(Boolean, nullable=False, default=True)
    created_by  = Column(UUID(as_uuid=True), ForeignKey("admins.id", ondelete="SET NULL"), nullable=True)
    created_at  = Column(DateTime(timezone=True), default=_now)

    admin = relationship("Admin", foreign_keys=[created_by])


class DesktopFraudDetection(Base):
    __tablename__ = "desktop_fraud_detections"
    __table_args__ = (
        UniqueConstraint("rule_id", "transcript_id", name="uq_fraud_rule_transcript"),
    )

    id            = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    rule_id       = Column(UUID(as_uuid=True), ForeignKey("desktop_fraud_rules.id", ondelete="CASCADE"), nullable=False)
    transcript_id = Column(UUID(as_uuid=True), ForeignKey("live_call_transcripts.id", ondelete="CASCADE"), nullable=False)
    session_id    = Column(String(100), nullable=False, index=True)
    user_id       = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    teleop_name   = Column(String(255), nullable=True)
    machine_id    = Column(String(100), nullable=True)
    machine_name  = Column(String(255), nullable=True)
    speaker       = Column(String(10), default="agent")
    matched_text  = Column(String(255), nullable=False)
    chunk_text    = Column(Text, nullable=False)
    chunk_index   = Column(Integer, default=0)
    spoken_at     = Column(DateTime(timezone=True))
    detected_at   = Column(DateTime(timezone=True), default=_now)

    rule = relationship("DesktopFraudRule")
    transcript = relationship("LiveCallTranscript")
    user = relationship("User", foreign_keys=[user_id])


async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


async def create_tables():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
