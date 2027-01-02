"""Bounded, private image OCR for the Live Scan review screen."""

from __future__ import annotations

import hmac
import io
import math
import os
import subprocess

from fastapi import APIRouter, File, Header, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_SOURCE_PIXELS = 48_000_000
MAX_OCR_PIXELS = 8_000_000
router = APIRouter()


@router.post("/api/ocr/extract")
async def extract_text(
    file: UploadFile = File(...), authorization: str | None = Header(default=None)
) -> dict[str, str]:
    token = os.getenv("OCR_SERVICE_TOKEN", "")
    if not token:
        raise HTTPException(status_code=503, detail="OCR is not configured.")
    if not authorization or not hmac.compare_digest(authorization, f"Bearer {token}"):
        raise HTTPException(status_code=403, detail="OCR access denied.")

    image = await file.read(MAX_IMAGE_BYTES + 1)
    if not image or len(image) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image must be at most 5 MB.")
    is_png = image.startswith(b"\x89PNG\r\n\x1a\n")
    is_jpeg = image.startswith(b"\xff\xd8\xff")
    if not (is_png or is_jpeg):
        raise HTTPException(status_code=400, detail="Upload a PNG or JPEG image.")

    try:
        with Image.open(io.BytesIO(image)) as opened:
            if opened.format not in {"PNG", "JPEG"}:
                raise ValueError("Unsupported image format")
            if opened.width * opened.height > MAX_SOURCE_PIXELS:
                raise HTTPException(status_code=413, detail="Image dimensions are too large.")
            opened.verify()
        with Image.open(io.BytesIO(image)) as opened:
            if opened.width * opened.height > MAX_OCR_PIXELS:
                scale = math.sqrt(MAX_OCR_PIXELS / (opened.width * opened.height))
                target = (max(1, int(opened.width * scale)), max(1, int(opened.height * scale)))
                opened.draft("RGB", target)
                opened.thumbnail(target, Image.Resampling.LANCZOS)
                if "A" in opened.getbands():
                    background = Image.new("RGB", opened.size, "white")
                    background.paste(opened, mask=opened.getchannel("A"))
                    prepared = background
                else:
                    prepared = opened.convert("RGB")
                output = io.BytesIO()
                prepared.save(output, format="JPEG", quality=90)
                image = output.getvalue()
    except Image.DecompressionBombError:
        raise HTTPException(status_code=413, detail="Image dimensions are too large.") from None
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError):
        raise HTTPException(status_code=400, detail="The image could not be decoded.") from None

    try:
        result = subprocess.run(
            ["tesseract", "stdin", "stdout", "-l", "khm+eng", "--psm", "3"],
            input=image,
            capture_output=True,
            timeout=25,
            check=False,
        )
    except (FileNotFoundError, subprocess.TimeoutExpired):
        raise HTTPException(status_code=503, detail="OCR is unavailable.") from None

    if result.returncode != 0:
        raise HTTPException(status_code=503, detail="OCR could not process this image.")
    return {"text": result.stdout.decode("utf-8", errors="replace").strip()[:30_000]}
