"""
Generate src-tauri/icons/* for Tauri Windows/macOS bundling.
Requires: pip install pillow
Run from voice-mixer/: python scripts/generate_tauri_icons.py
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ICONS = ROOT / "src-tauri" / "icons"

# VoiceScore-ish blue — replace with branding via `npm run tauri icon ./your-logo.png` later
RGBA = (37, 99, 235, 255)


def main() -> None:
    ICONS.mkdir(parents=True, exist_ok=True)
    for size, name in [(32, "32x32.png"), (128, "128x128.png"), (256, "128x128@2x.png")]:
        img = Image.new("RGBA", (size, size), RGBA)
        img.save(ICONS / name)

    img256 = Image.new("RGBA", (256, 256), RGBA)
    img256.save(
        ICONS / "icon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )

    img1024 = Image.new("RGBA", (1024, 1024), RGBA)
    img1024.save(ICONS / "icon.icns", format="ICNS")
    print(f"Wrote icons under {ICONS}")


if __name__ == "__main__":
    main()
