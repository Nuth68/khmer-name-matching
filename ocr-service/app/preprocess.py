"""Image preprocessing pipeline for Khmer + Latin OCR name lines.

Stages:
1. Selective Manual Histogram Equalization (only for low-contrast crops)
2. 2D DFT illumination / background suppression filter
3. Morphological cleanup (speckle removal + stroke stabilization)
4. Aspect-ratio preserving resize to height=48px with white right-padding
"""

from __future__ import annotations

import cv2
import numpy as np


TARGET_HEIGHT = 48


def manual_histogram_equalization(gray: np.ndarray) -> np.ndarray:
    """Manual CDF-based histogram equalization on a uint8 grayscale image."""
    hist = np.bincount(gray.ravel(), minlength=256).astype(np.float64)
    cdf = hist.cumsum()
    cdf_nonzero = cdf[cdf > 0]
    if cdf_nonzero.size == 0 or cdf[-1] == cdf_nonzero[0]:
        return gray.copy()
    lut = np.clip(
        np.round((cdf - cdf_nonzero[0]) / (cdf[-1] - cdf_nonzero[0]) * 255.0),
        0,
        255,
    ).astype(np.uint8)
    return lut[gray]


def selective_manual_he(gray: np.ndarray, std_threshold: float = 42.0) -> np.ndarray:
    """Apply manual HE only when the image has low global contrast."""
    if float(np.std(gray)) < std_threshold:
        return manual_histogram_equalization(gray)
    return gray


def dft_illumination_filter(gray: np.ndarray, cutoff_ratio: float = 0.04) -> np.ndarray:
    """2D DFT high-pass illumination filter to remove shadows/uneven lighting."""
    f = gray.astype(np.float32)
    h, w = f.shape
    freq = np.fft.fftshift(np.fft.fft2(f))

    cy, cx = h // 2, w // 2
    r_y = max(1, int(h * cutoff_ratio))
    r_x = max(1, int(w * cutoff_ratio))

    yy, xx = np.ogrid[:h, :w]
    dist_sq = ((yy - cy) / float(r_y)) ** 2 + ((xx - cx) / float(r_x)) ** 2
    # Soft Gaussian high-pass filter keeping a small DC floor to preserve brightness.
    mask = 1.0 - np.exp(-dist_sq / 2.0)
    mask = 0.15 + 0.85 * mask

    filtered = np.real(np.fft.ifft2(np.fft.ifftshift(freq * mask)))
    filtered = cv2.normalize(filtered, None, 0, 255, cv2.NORM_MINMAX)
    return filtered.astype(np.uint8)


def morph_cleanup(gray: np.ndarray) -> np.ndarray:
    """Light morphological cleanup to remove tiny speckles without breaking Khmer subscripts."""
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (2, 2))
    opened = cv2.morphologyEx(gray, cv2.MORPH_OPEN, kernel)
    return opened


def resize_and_pad(
    gray: np.ndarray,
    target_h: int = TARGET_HEIGHT,
    min_w: int = 32,
    pad_to_multiple: int = 8,
) -> np.ndarray:
    """Resize preserving aspect ratio to target_h and pad right with white."""
    h, w = gray.shape[:2]
    if h == 0 or w == 0:
        return np.full((target_h, min_w), 255, dtype=np.uint8)

    scale = target_h / float(h)
    new_w = max(min_w, int(round(w * scale)))
    interp = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_CUBIC
    resized = cv2.resize(gray, (new_w, target_h), interpolation=interp)

    rem = new_w % pad_to_multiple
    if rem != 0:
        pad_w = pad_to_multiple - rem
        resized = cv2.copyMakeBorder(
            resized, 0, 0, 0, pad_w, cv2.BORDER_CONSTANT, value=255
        )
    return resized


def preprocess_image(
    image: np.ndarray,
    *,
    use_he: bool = True,
    use_dft: bool = True,
    use_morph: bool = True,
    target_h: int = TARGET_HEIGHT,
) -> np.ndarray:
    """Full configurable preprocessing pipeline returning uint8 image (target_h, W)."""
    if image.ndim == 3:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    else:
        gray = image.copy()

    if use_he:
        gray = selective_manual_he(gray)
    if use_dft:
        gray = dft_illumination_filter(gray)
    if use_morph:
        gray = morph_cleanup(gray)

    return resize_and_pad(gray, target_h=target_h)


def to_model_tensor(gray_48: np.ndarray) -> np.ndarray:
    """Normalize (H, W) uint8 image into (1, 1, H, W) float32 tensor in [-1, 1]."""
    arr = gray_48.astype(np.float32) / 255.0
    arr = (arr - 0.5) / 0.5
    return arr[np.newaxis, np.newaxis, :, :]
