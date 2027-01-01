"""Script detection and confidence thresholding utilities for OCR output."""

from __future__ import annotations

import re

KHMER_RE = re.compile(r"[\u1780-\u17ff]")
LATIN_RE = re.compile(r"[A-Za-z]")

DEFAULT_REVIEW_THRESHOLD = 0.75
DEFAULT_HIGH_CONFIDENCE = 0.90


def detect_script(text: str) -> str:
    """Classify extracted text script as 'kh', 'la', 'mixed', or 'unknown'."""
    has_khmer = bool(KHMER_RE.search(text or ""))
    has_latin = bool(LATIN_RE.search(text or ""))
    if has_khmer and has_latin:
        return "mixed"
    if has_khmer:
        return "kh"
    if has_latin:
        return "la"
    return "unknown"


def confidence_band(
    confidence: float,
    review_threshold: float = DEFAULT_REVIEW_THRESHOLD,
    high_threshold: float = DEFAULT_HIGH_CONFIDENCE,
) -> dict[str, object]:
    """Return structured confidence decision for human-in-the-loop review."""
    if confidence >= high_threshold:
        band = "high"
        needs_review = False
    elif confidence >= review_threshold:
        band = "medium"
        needs_review = True
    else:
        band = "low"
        needs_review = True

    return {
        "band": band,
        "needsReview": needs_review,
        "reviewThreshold": review_threshold,
        "highThreshold": high_threshold,
    }
