from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql+asyncpg://postgres:14718514@localhost:5432/voice_scoring"
    SECRET_KEY: str = "your-super-secret-key-change-in-production-min-32-chars"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    UPLOAD_DIR: str = "./uploads"
    MAX_FILE_SIZE_MB: int = 50

    # ── AI Agent / RAG ────────────────────────────────────────────────────────
    OPENAI_API_KEY: str = ""           # Used for OpenAI chat + embeddings
    LLM_BASE_URL: str = ""             # OpenAI-compatible endpoint; leave empty for openai.com
    LLM_MODEL: str = "gpt-5-nano"      # Model name for the agent chat
    AGENT_NAME: str = "Alex"
    AGENT_COMPANY: str = "Apex Services"
    RAG_TOP_K: int = 4                 # Number of chunks to inject into context
    # Drop chunks below these scores so the LLM is not fed unrelated KB rows.
    RAG_MIN_RELEVANCE_COSINE: float = 0.30   # embedding cosine (OpenAI embeddings)
    RAG_MIN_RELEVANCE_KEYWORD: float = 0.14  # keyword fallback overlap score

    # Live voice coaching. Leave base URL empty to use OpenAI cloud.
    LIVE_COACH_ENABLED: bool = True
    LIVE_COACH_LLM_BASE_URL: str = ""
    LIVE_COACH_LLM_MODEL: str = "gpt-5-nano"
    LIVE_COACH_LLM_API_KEY: str = ""
    LIVE_COACH_LLM_TEMPERATURE: float = 0.7
    LIVE_COACH_LLM_MAX_TOKENS: int = 280
    LIVE_COACH_LLM_CTX_SIZE: int = 4096
    LIVE_COACH_LLM_GPU_LAYERS: int = 99
    LIVE_COACH_WHISPER_MODEL_SIZE: str = "base"
    AGENT_WHISPER_MODEL_SIZE: str = "tiny"
    AGENT_WHISPER_LANGUAGE: str = "en"
    LIVE_COACH_HELPER_PYTHON: str = (
        r"C:\Users\pc\AppData\Local\Python\pythoncore-3.14-64\python.exe"
    )
    LIVE_COACH_PIPER_EXE: str = (
        r"C:\Users\pc\AppData\Local\Python\pythoncore-3.14-64\Scripts\piper.exe"
    )
    LIVE_COACH_VOICE_MODEL: str = (
        r"C:\Users\pc\Desktop\PFE\Model_AI\Agent\en_US-lessac-medium.onnx"
    )
    LIVE_COACH_TTS_SAMPLE_RATE: int = 22050
    LIVE_COACH_SERVER_EXE: str = (
        r"C:\Users\pc\Desktop\PFE\Model_AI\llama-b8814-bin-win-cuda-12.4-x64\llama-server.exe"
    )
    LIVE_COACH_MODEL_PATH: str = (
        r"C:\Users\pc\.lmstudio\models\microsoft\Phi-3-mini-4k-instruct-gguf\Phi-3-mini-4k-instruct-q4.gguf"
    )

    class Config:
        env_file = ".env"


@lru_cache()
def get_settings():
    return Settings()
