from pathlib import Path

import aiofiles
from fastapi import HTTPException, UploadFile

from config import get_settings
from voice_analyzer import VoiceAnalyzer

settings = get_settings()

UPLOAD_DIR = Path(settings.UPLOAD_DIR)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

IMAGE_DIR = UPLOAD_DIR / "images"
IMAGE_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_AUDIO_EXTENSIONS = {".mp3", ".wav", ".flac", ".ogg", ".m4a", ".webm"}
MAX_AUDIO_BYTES = settings.MAX_FILE_SIZE_MB * 1024 * 1024

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024

FEATURES_EXCLUDE = {"audio_duration", "total_word_count", "avg_pause_duration"}

voice_analyzer = VoiceAnalyzer()


async def save_image(file: UploadFile, subfolder: str, entity_id: str) -> str:
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            400,
            f"Unsupported image type: {file.content_type}. Use JPEG, PNG, WebP or GIF.",
        )

    content = await file.read()
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Image too large. Maximum size is 5 MB.")

    ext = Path(file.filename).suffix.lower() or ".jpg"
    dest_dir = IMAGE_DIR / subfolder
    dest_dir.mkdir(parents=True, exist_ok=True)
    file_path = dest_dir / f"{entity_id}{ext}"

    async with aiofiles.open(file_path, "wb") as handle:
        await handle.write(content)

    return f"/uploads/images/{subfolder}/{entity_id}{ext}"
