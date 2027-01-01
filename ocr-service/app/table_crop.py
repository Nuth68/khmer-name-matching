"""OpenCV table-image preprocessing and automatic name-cell dataset cropper.

Handles two common raw inputs:
1. Shadowed printed table photos (no vertical borders, tilted, uneven lighting)
   -> shadow removal + auto-deskew + horizontal-line detection + span cropping
2. Digital spreadsheet screenshots (full H/V grid, red spellcheck squiggles)
   -> red-channel suppression + H/V grid detection + exact cell cropping

Outputs into <output_dir>/:
    images_raw/          raw grayscale crops
    images_clean/        cleaned (shadow/squiggle removed, borders trimmed) crops
    images_clean_48px/   cleaned crops resized & padded to target_h (default 48px)
    shadow_removed.png   full-page cleaned image (useful for reports/slides)
    debug_grid.jpg       visual overlay of detected rows & column boundaries
    labels_template.txt  TSV template (images_clean/<file>\\t) ready for labeling

CLI usage (from ocr-service/):
    PYTHONPATH=. .venv/bin/python -m app.table_crop \
        --input path/to/raw_image.jpg \
        --output data/my_crops \
        --prefix sheet01
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Literal

import cv2
import numpy as np

from app.preprocess import TARGET_HEIGHT, resize_and_pad

CropMode = Literal["auto", "grid", "photo"]


def suppress_red_marks(bgr: np.ndarray, *, min_red_ratio: float = 0.0005) -> tuple[np.ndarray, bool]:
    """Use the red channel when notable red marks (spellcheck squiggles/stamps) exist.

    Black text stays dark in the red channel, while bright red lines become white.
    Returns (grayscale_image, used_red_channel).
    """
    b, g, r = cv2.split(bgr)
    red_pixels = (r.astype(np.int16) - np.maximum(b, g).astype(np.int16)) > 45
    ratio = float(np.count_nonzero(red_pixels)) / float(red_pixels.size)
    if ratio >= min_red_ratio:
        return r.copy(), True
    return cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY), False


def remove_shadow(gray: np.ndarray, sigma: float = 35.0) -> np.ndarray:
    """Flatten uneven lighting/shadows via Gaussian background division."""
    bg = cv2.GaussianBlur(gray, (0, 0), sigmaX=sigma, sigmaY=sigma)
    bg = np.maximum(bg, 1)
    return cv2.divide(gray, bg, scale=255)


def estimate_skew_angle(gray: np.ndarray) -> float:
    """Estimate small page tilt (in degrees) from near-horizontal edges."""
    edges = cv2.Canny(gray, 50, 150, apertureSize=3)
    min_len = max(80, gray.shape[1] // 4)
    lines = cv2.HoughLinesP(
        edges, 1, np.pi / 720, threshold=100, minLineLength=min_len, maxLineGap=20
    )
    if lines is None:
        return 0.0

    angles: list[float] = []
    for line in lines[:, 0, :]:
        x1, y1, x2, y2 = (int(v) for v in line)
        dx, dy = x2 - x1, y2 - y1
        if abs(dx) < min_len // 2:
            continue
        angle = float(np.degrees(np.arctan2(dy, dx)))
        if -10.0 <= angle <= 10.0:
            angles.append(angle)
    return float(np.median(angles)) if angles else 0.0


def rotate_image(image: np.ndarray, angle_deg: float) -> np.ndarray:
    """Rotate image around its center with white border padding."""
    h, w = image.shape[:2]
    center = (w / 2.0, h / 2.0)
    mat = cv2.getRotationMatrix2D(center, angle_deg, 1.0)
    border_val = (255, 255, 255) if image.ndim == 3 else 255
    return cv2.warpAffine(
        image, mat, (w, h), flags=cv2.INTER_CUBIC, borderValue=border_val
    )


def _cluster_positions(indices: np.ndarray, min_gap: int = 8) -> list[int]:
    if indices.size == 0:
        return []
    groups: list[list[int]] = [[int(indices[0])]]
    for idx in indices[1:]:
        val = int(idx)
        if val - groups[-1][-1] > min_gap:
            groups.append([val])
        else:
            groups[-1].append(val)
    return [int(round(float(np.mean(g)))) for g in groups]


def detect_grid_lines(
    gray_clean: np.ndarray,
    *,
    horiz_frac: float = 0.25,
    vert_frac: float = 0.50,
    min_gap: int = 8,
) -> tuple[list[int], list[int], int, int]:
    """Detect horizontal and vertical table line coordinates and horizontal span."""
    h, w = gray_clean.shape[:2]
    # Crisp digital screenshots keep thin edge borders better with global threshold.
    is_bright_uniform = float(np.percentile(gray_clean, 90)) >= 240 and float(np.std(gray_clean)) < 95
    if is_bright_uniform:
        bw = (gray_clean < 185).astype(np.uint8) * 255
    else:
        bw = cv2.adaptiveThreshold(
            gray_clean, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 31, 15
        )
    hk = cv2.getStructuringElement(cv2.MORPH_RECT, (max(40, w // 5), 1))
    vk = cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(40, h // 4)))
    h_mask = cv2.morphologyEx(bw, cv2.MORPH_OPEN, hk)
    v_mask = cv2.morphologyEx(bw, cv2.MORPH_OPEN, vk)

    h_proj = h_mask.sum(axis=1)
    v_proj = v_mask.sum(axis=0)
    ys = _cluster_positions(np.where(h_proj > h_proj.max() * horiz_frac)[0], min_gap=min_gap) if h_proj.max() > 0 else []
    xs = _cluster_positions(np.where(v_proj > v_proj.max() * vert_frac)[0], min_gap=min_gap) if v_proj.max() > 0 else []

    col_support = h_mask.sum(axis=0)
    active_x = np.where(col_support > col_support.max() * 0.25)[0] if col_support.max() > 0 else np.array([])
    if active_x.size >= 2:
        x_left, x_right = int(active_x[0]), int(active_x[-1])
    elif len(xs) >= 2:
        x_left, x_right = xs[0], xs[-1]
    else:
        x_left, x_right = 0, w - 1

    return ys, xs, x_left, x_right


def infer_body_rows(
    line_ys: list[int], *, skip_header: bool = True
) -> list[tuple[int, int]]:
    """Build clean (y1, y2) data row bands from detected horizontal lines.

    Handles both exact grid lines (skips tall header rows) and slightly faded
    lines (uses median row height when lines are uniformly spaced).
    """
    if len(line_ys) < 2:
        return []

    gaps = [b - a for a, b in zip(line_ys[:-1], line_ys[1:])]
    body_gaps = [g for g in gaps if g >= 12]
    med_gap = float(np.median(body_gaps)) if body_gaps else float(np.median(gaps))

    # Drop leading header bands whose height exceeds 1.12x median row height,
    # and trim trailing outlier lines outside the table (e.g., page edge/footer).
    start_idx = 0
    end_idx = len(line_ys) - 1
    while end_idx > start_idx + 1 and (line_ys[end_idx] - line_ys[end_idx - 1]) > med_gap * 1.6:
        end_idx -= 1
    while start_idx < end_idx and (line_ys[start_idx + 1] - line_ys[start_idx]) > med_gap * 1.6:
        start_idx += 1

    if skip_header:
        while start_idx < end_idx and (line_ys[start_idx + 1] - line_ys[start_idx]) > med_gap * 1.12:
            start_idx += 1
        # If all gaps were similar (e.g., Excel screenshot), still skip row 0 header.
        if start_idx == 0 and (end_idx - start_idx) >= 3:
            start_idx = 1

    filtered_ys = line_ys[start_idx : end_idx + 1]
    if len(filtered_ys) < 2:
        return []

    sub_gaps = [b - a for a, b in zip(filtered_ys[:-1], filtered_ys[1:])]
    # Use uniform interpolation if any gap is far off (e.g., missing/merged line).
    if med_gap > 0 and any(g > med_gap * 1.6 or g < med_gap * 0.5 for g in sub_gaps):
        y_start, y_end = filtered_ys[0], filtered_ys[-1]
        n_rows = max(1, int(round((y_end - y_start) / med_gap)))
        edges = [
            int(round(y_start + i * (y_end - y_start) / n_rows))
            for i in range(n_rows + 1)
        ]
        return [(edges[i], edges[i + 1]) for i in range(n_rows)]

    return [(filtered_ys[i], filtered_ys[i + 1]) for i in range(len(filtered_ys) - 1)]


def trim_border_lines(crop: np.ndarray, edge_px: int = 3, dark_thresh: int = 160) -> np.ndarray:
    """Replace residual full-width dark table borders near top/bottom edges with white."""
    out = crop.copy()
    h, w = out.shape[:2]
    if h <= edge_px * 2 or w == 0:
        return out
    for y in list(range(edge_px)) + list(range(h - edge_px, h)):
        dark_ratio = float(np.count_nonzero(out[y] < dark_thresh)) / float(w)
        if dark_ratio > 0.65:
            out[y] = 255
    return out


def crop_table_to_dataset(
    image_path: str | Path,
    output_dir: str | Path,
    *,
    prefix: str = "sheet",
    mode: CropMode = "auto",
    khmer_col: int = 3,
    latin_col: int = 2,
    khmer_span: tuple[float, float] = (0.14, 0.375),
    latin_span: tuple[float, float] = (0.385, 0.72),
    pad_y: int = 2,
    pad_x: int = 2,
    target_h: int = TARGET_HEIGHT,
    shadow_sigma: float = 35.0,
    deskew: bool = True,
    skip_header: bool = True,
    max_rows: int | None = None,
) -> dict[str, object]:
    """Extract clean Khmer & Latin name-cell crops from a raw table photo/screenshot."""
    src_path = Path(image_path)
    out_root = Path(output_dir)
    raw_dir = out_root / "images_raw"
    clean_dir = out_root / "images_clean"
    clean48_dir = out_root / "images_clean_48px"
    for d in (raw_dir, clean_dir, clean48_dir):
        d.mkdir(parents=True, exist_ok=True)

    bgr = cv2.imread(str(src_path), cv2.IMREAD_COLOR)
    if bgr is None:
        raise FileNotFoundError(f"Could not read image: {src_path}")

    gray_orig = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    base_gray, used_red = suppress_red_marks(bgr)

    # Initial skew correction on photo-like images
    skew_angle = 0.0
    if deskew:
        skew_angle = estimate_skew_angle(base_gray)
        if abs(skew_angle) >= 0.2:
            bgr = rotate_image(bgr, skew_angle)
            gray_orig = rotate_image(gray_orig, skew_angle)
            base_gray = rotate_image(base_gray, skew_angle)
        else:
            skew_angle = 0.0

    # Determine shadow intensity: apply background division when lighting varies noticeably
    bg_probe = cv2.GaussianBlur(base_gray, (0, 0), sigmaX=shadow_sigma, sigmaY=shadow_sigma)
    lighting_spread = float(np.std(bg_probe))
    applied_shadow_removal = lighting_spread >= 18.0
    clean_full = remove_shadow(base_gray, sigma=shadow_sigma) if applied_shadow_removal else base_gray.copy()
    cv2.imwrite(str(out_root / "shadow_removed.png"), clean_full)

    line_ys, line_xs, x_left, x_right = detect_grid_lines(clean_full)
    if mode == "auto":
        resolved_mode: Literal["grid", "photo"] = "grid" if len(line_xs) >= 5 else "photo"
    else:
        resolved_mode = mode

    row_bands = infer_body_rows(line_ys, skip_header=skip_header)
    if max_rows is not None:
        row_bands = row_bands[:max_rows]
    if not row_bands:
        raise RuntimeError(
            f"No table rows detected in {src_path} (found {len(line_ys)} horizontal lines)."
        )

    h, w = clean_full.shape[:2]
    if resolved_mode == "grid":
        if max(khmer_col, latin_col) + 1 >= len(line_xs):
            raise RuntimeError(
                f"Detected only {len(line_xs)} vertical lines; cannot slice columns "
                f"latin_col={latin_col}, khmer_col={khmer_col}. Try --mode photo."
            )
        la_x1, la_x2 = line_xs[latin_col] + pad_x, line_xs[latin_col + 1] - pad_x
        kh_x1, kh_x2 = line_xs[khmer_col] + pad_x, line_xs[khmer_col + 1] - pad_x
    else:
        tw = max(1, x_right - x_left)
        kh_x1 = max(0, x_left + int(round(tw * khmer_span[0])))
        kh_x2 = min(w, x_left + int(round(tw * khmer_span[1])))
        la_x1 = max(0, x_left + int(round(tw * latin_span[0])))
        la_x2 = min(w, x_left + int(round(tw * latin_span[1])))

    # Save visual debug overlay
    dbg = bgr.copy()
    for y1, y2 in row_bands:
        cv2.line(dbg, (x_left, y1), (x_right, y1), (0, 220, 0), 1)
    cv2.line(dbg, (x_left, row_bands[-1][1]), (x_right, row_bands[-1][1]), (0, 220, 0), 1)
    for x in (kh_x1, kh_x2):
        cv2.line(dbg, (x, row_bands[0][0]), (x, row_bands[-1][1]), (255, 100, 0), 2)
    for x in (la_x1, la_x2):
        cv2.line(dbg, (x, row_bands[0][0]), (x, row_bands[-1][1]), (0, 140, 255), 2)
    cv2.imwrite(str(out_root / "debug_grid.jpg"), dbg)

    label_lines: list[str] = []
    for idx, (y1, y2) in enumerate(row_bands, start=1):
        cy1 = max(0, y1 + pad_y)
        cy2 = min(h, y2 - pad_y)
        if cy2 <= cy1:
            continue

        for tag, (cx1, cx2) in (("kh", (kh_x1, kh_x2)), ("la", (la_x1, la_x2))):
            if cx2 <= cx1:
                continue
            fname = f"{prefix}_r{idx:02d}_{tag}.png"
            raw_crop = gray_orig[cy1:cy2, cx1:cx2]
            clean_crop = trim_border_lines(clean_full[cy1:cy2, cx1:cx2])
            clean48_crop = resize_and_pad(clean_crop, target_h=target_h)

            cv2.imwrite(str(raw_dir / fname), raw_crop)
            cv2.imwrite(str(clean_dir / fname), clean_crop)
            cv2.imwrite(str(clean48_dir / fname), clean48_crop)
            label_lines.append(f"images_clean/{fname}\t")

    template_path = out_root / "labels_template.txt"
    template_path.write_text("\n".join(label_lines) + "\n", encoding="utf-8")

    return {
        "input": str(src_path),
        "output_dir": str(out_root),
        "mode": resolved_mode,
        "used_red_channel": used_red,
        "applied_shadow_removal": applied_shadow_removal,
        "lighting_spread": round(lighting_spread, 2),
        "skew_angle_deg": round(skew_angle, 3),
        "horizontal_lines": len(line_ys),
        "vertical_lines": len(line_xs),
        "rows_cropped": len(row_bands),
        "crops_saved": len(label_lines),
        "labels_template": str(template_path),
    }


def _parse_span(raw: str) -> tuple[float, float]:
    parts = [p.strip() for p in raw.split(",")]
    if len(parts) != 2:
        raise argparse.ArgumentTypeError("Span must be 'start,end', e.g. '0.125,0.37'")
    a, b = float(parts[0]), float(parts[1])
    if not (0.0 <= a < b <= 1.0):
        raise argparse.ArgumentTypeError("Span values must satisfy 0 <= start < end <= 1")
    return a, b


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Crop Khmer & Latin name cells from a raw table photo or screenshot."
    )
    parser.add_argument("--input", required=True, help="Path to raw table image.")
    parser.add_argument("--output", required=True, help="Output dataset directory.")
    parser.add_argument("--prefix", default="sheet", help="Filename prefix for saved crops.")
    parser.add_argument("--mode", choices=("auto", "grid", "photo"), default="auto")
    parser.add_argument("--latin-col", type=int, default=2, help="0-indexed column for Latin names (grid mode).")
    parser.add_argument("--khmer-col", type=int, default=3, help="0-indexed column for Khmer names (grid mode).")
    parser.add_argument("--khmer-span", type=_parse_span, default=(0.14, 0.375), help="x-fraction 'a,b' for photo mode.")
    parser.add_argument("--latin-span", type=_parse_span, default=(0.385, 0.72), help="x-fraction 'a,b' for photo mode.")
    parser.add_argument("--pad-y", type=int, default=2)
    parser.add_argument("--pad-x", type=int, default=2)
    parser.add_argument("--target-h", type=int, default=TARGET_HEIGHT)
    parser.add_argument("--shadow-sigma", type=float, default=35.0)
    parser.add_argument("--no-deskew", action="store_true")
    parser.add_argument("--include-header", action="store_true")
    parser.add_argument("--max-rows", type=int, default=None)
    args = parser.parse_args()

    summary = crop_table_to_dataset(
        args.input,
        args.output,
        prefix=args.prefix,
        mode=args.mode,
        khmer_col=args.khmer_col,
        latin_col=args.latin_col,
        khmer_span=args.khmer_span,
        latin_span=args.latin_span,
        pad_y=args.pad_y,
        pad_x=args.pad_x,
        target_h=args.target_h,
        shadow_sigma=args.shadow_sigma,
        deskew=not args.no_deskew,
        skip_header=not args.include_header,
        max_rows=args.max_rows,
    )
    for k, v in summary.items():
        print(f"{k}: {v}")


if __name__ == "__main__":
    main()
