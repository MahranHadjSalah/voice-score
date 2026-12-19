from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.routers.admin import router as admin_router
from app.api.routers.auth import router as auth_router
from app.api.routers.rag import admin_rag_router, manager_agent_router, staff_feedback_router, user_agent_router
from app.api.routers.marketplace import public_router, staff_marketplace_router
from app.api.routers.staff_voice import router as staff_voice_router
from app.api.routers.teleop_dashboard import router as teleop_dashboard_router
from app.api.routers.tickets import staff_ticket_router, user_ticket_router
from app.api.routers.user import router as user_router
from app.api.routers.desktop import router as desktop_router
from app.core.bootstrap import lifespan
from app.services.media import UPLOAD_DIR

app = FastAPI(title="VoiceScore API", version="2.2.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        # Web frontend (CRA dev / build served by Nginx in prod)
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        # Tauri v1 (legacy)
        "tauri://localhost",
        # Tauri v2 dev server
        "http://localhost:1420",
        "http://127.0.0.1:1420",
        # Tauri v2 production WebView2 origins on Windows
        "https://tauri.localhost",
        "http://tauri.localhost",
    ],
    # Tauri v2 production webviews can also use bundle-specific origins
    # like https://<window-label>.localhost. Match those too.
    allow_origin_regex=r"^(https?:\/\/[a-zA-Z0-9_-]+\.localhost(:\d+)?|tauri:\/\/localhost)$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    allow_headers=["*"],
    expose_headers=["*"],
    max_age=3600,
)

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(user_router)
app.include_router(admin_rag_router)
app.include_router(user_agent_router)
app.include_router(staff_feedback_router)
app.include_router(manager_agent_router)
app.include_router(staff_voice_router)
app.include_router(teleop_dashboard_router)
app.include_router(staff_ticket_router)
app.include_router(user_ticket_router)
app.include_router(public_router)
app.include_router(staff_marketplace_router)
app.include_router(desktop_router)
