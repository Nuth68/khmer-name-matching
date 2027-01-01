"""FastAPI server exposing POST /api/ocr/extract-name."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import torch
from fastapi import FastAPI, File, HTTPException, UploadFile

from app.model import CRNNResNet18, LabelConverter
from app.preprocess import TARGET_HEIGHT, preprocess_image, to_model_tensor
from app.utils import confidence_band, detect_script

WEIGHTS_PATH = Path(__file__).resolve().parent.parent / "weights" / "best_crnn_resnet18.pth"

app = FastAPI(
    title="Khmer & Latin OCR Service",
    version="0.1.0",
    description="CRNNResNet18 + CTC OCR microservice for extracting Khmer and Latin name lines.",
)


@lru_cache(maxsize=1)
def _load_model() -> tuple[CRNNResNet18, LabelConverter, int, torch.device] | None:
    if not WEIGHTS_PATH.exists():
        return None
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    ckpt = torch.load(WEIGHTS_PATH, map_location=device)
    alphabet = str(ckpt["alphabet"])
    img_h = int(ckpt.get("img_h", TARGET_HEIGHT))
    converter = LabelConverter(alphabet)
    model = CRNNResNet18(num_classes=converter.num_classes).to(device)
    model.load_state_dict(ckpt["model_state"])
    model.eval()
    return model, converter, img_h, device


@app.get("/api/health")
def health() -> dict[str, object]:
    loaded = WEIGHTS_PATH.exists()
    return {"status": "ok", "modelLoaded": loaded, "weightsPath": str(WEIGHTS_PATH.name)}


@app.post("/api/ocr/extract-name")
async def extract_name(file: UploadFile = File(...)) -> dict[str, object]:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")

    buf = np.frombuffer(raw, dtype=np.uint8)
    image = cv2.imdecode(buf, cv2.IMREAD_COLOR)
    if image is None:
        raise HTTPException(status_code=400, detail="Invalid or unsupported image format.")

    bundle = _load_model()
    if bundle is None:
        raise HTTPException(
            status_code=503,
            detail="OCR model weights (weights/best_crnn_resnet18.pth) are not available yet. Run training/train.py first.",
        )

    model, converter, img_h, device = bundle
    processed = preprocess_image(image, target_h=img_h)
    tensor = torch.from_numpy(to_model_tensor(processed)).to(device)

    with torch.no_grad():
        log_probs = model(tensor)
        text, confidence = converter.decode_with_confidence(log_probs)[0]

    script = detect_script(text)
    band = confidence_band(confidence)

    return {
        "success": True,
        "data": {
            "text": text,
            "script": script,
            "confidence": confidence,
            **band,
        },
    }
