"""Bounded internal FastAPI interface for batched column detection."""

from typing import Annotated
import logging

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from column_detection import MODEL_ID, get_column_detector

COLUMN_DETECTION_PATH = "/api/import/columns"
MAX_COLUMN_REQUEST_BYTES = 1024 * 1024
router = APIRouter()
logger = logging.getLogger(__name__)
Sample = Annotated[str, StringConstraints(max_length=180)]


class Column(BaseModel):
    index: int = Field(ge=0, lt=128)
    header: Sample
    samples: list[Sample] = Field(max_length=8)


class DetectionRequest(BaseModel):
    columns: list[Column] = Field(min_length=1, max_length=128)


@router.post(COLUMN_DETECTION_PATH)
def detect_columns(payload: DetectionRequest):
    if len({column.index for column in payload.columns}) != len(payload.columns):
        raise HTTPException(status_code=422, detail="Column indices must be unique")
    try:
        results = get_column_detector().detect([column.model_dump() for column in payload.columns])
    except Exception as exc:
        logger.warning("Column detection is unavailable (%s)", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Local column detection is unavailable") from None
    return {"model": MODEL_ID, "columns": results}
