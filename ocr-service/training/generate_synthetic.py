"""Generate synthetic Khmer + Latin name-line images using Pillow (HarfBuzz/raqm)."""

from __future__ import annotations

import argparse
import csv
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

SERVICE_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = SERVICE_ROOT.parent
IMAGES_DIR = SERVICE_ROOT / "data" / "images"
TRAIN_LABELS = SERVICE_ROOT / "data" / "train_labels.txt"
VAL_LABELS = SERVICE_ROOT / "data" / "val_labels.txt"

DEFAULT_FONT_CANDIDATES = (
    "/usr/share/fonts/truetype/noto/NotoSansKhmer-Regular.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
)


def find_font(font_path: str | None) -> str:
    if font_path and Path(font_path).exists():
        return font_path
    for candidate in DEFAULT_FONT_CANDIDATES:
        if Path(candidate).exists():
            return candidate
    raise FileNotFoundError(
        "No usable TTF font found. Pass --font /path/to/NotoSansKhmer-Regular.ttf."
    )


def render_name_line(
    text: str,
    font_path: str,
    rng: random.Random,
    target_h: int = 48,
) -> Image.Image:
    font_size = rng.randint(24, 34)
    font = ImageFont.truetype(font_path, size=font_size, layout_engine=ImageFont.Layout.RAQM)
    bg = rng.randint(220, 255)
    fg = rng.randint(10, 60)

    dummy = Image.new("L", (16, 16), color=bg)
    draw = ImageDraw.Draw(dummy)
    bbox = draw.textbbox((0, 0), text, font=font)
    text_w = max(16, bbox[2] - bbox[0])
    text_h = max(16, bbox[3] - bbox[1])

    pad_x = rng.randint(8, 20)
    pad_y = max(4, (target_h - text_h) // 2)
    img = Image.new("L", (text_w + pad_x * 2, max(target_h, text_h + pad_y * 2)), color=bg)
    draw = ImageDraw.Draw(img)
    draw.text((pad_x - bbox[0], pad_y - bbox[1]), text, fill=fg, font=font)
    return img


def collect_names(csv_path: Path, limit: int) -> list[str]:
    names: list[str] = []
    seen: set[str] = set()
    with csv_path.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            for col in ("name_a", "name_b"):
                val = (row.get(col) or "").strip()
                if val and val not in seen:
                    seen.add(val)
                    names.append(val)
                    if len(names) >= limit:
                        return names
    return names


def generate_split(
    split_name: str,
    names: list[str],
    label_file: Path,
    font_path: str,
    rng: random.Random,
) -> None:
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    lines: list[str] = []
    for idx, text in enumerate(names):
        img = render_name_line(text, font_path, rng)
        filename = f"{split_name}_{idx:05d}.png"
        img.save(IMAGES_DIR / filename)
        lines.append(f"{filename}\t{text}")
    label_file.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate synthetic OCR training images.")
    parser.add_argument("--font", default=None, help="Path to Khmer-capable TTF font.")
    parser.add_argument("--train-limit", type=int, default=500)
    parser.add_argument("--val-limit", type=int, default=100)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    rng = random.Random(args.seed)
    font_path = find_font(args.font)
    train_names = collect_names(REPO_ROOT / "data" / "splits" / "train.csv", args.train_limit)
    val_names = collect_names(REPO_ROOT / "data" / "splits" / "val.csv", args.val_limit)

    generate_split("train", train_names, TRAIN_LABELS, font_path, rng)
    generate_split("val", val_names, VAL_LABELS, font_path, rng)
    print(f"Generated {len(train_names)} train and {len(val_names)} val images in {IMAGES_DIR}")


if __name__ == "__main__":
    main()
