"""Stream a Khmer + English line subset from Hugging Face for training from scratch.

Usage:
    # Overwrite with first dataset
    python -m training.download_hf_subset --dataset SoyVitou/KhmerSynthetic1M --prefix synth1m --train-limit 5000 --val-limit 500

    # Append a second dataset without overwriting existing files/labels
    python -m training.download_hf_subset --dataset SoyVitou/62k-images-khmer-printed-dataset --prefix printed62k --train-limit 5000 --val-limit 500 --append

Saves images into ocr-service/data/images/ and labels into:
    ocr-service/data/train_labels.txt
    ocr-service/data/val_labels.txt
"""

from __future__ import annotations

import argparse
import re
from pathlib import Path

SERVICE_ROOT = Path(__file__).resolve().parent.parent
IMAGES_DIR = SERVICE_ROOT / "data" / "images"
TRAIN_LABELS = SERVICE_ROOT / "data" / "train_labels.txt"
VAL_LABELS = SERVICE_ROOT / "data" / "val_labels.txt"

DEFAULT_DATASET = "mrrtmob/km_en_image_line"
_KHMER_SPACE_RE = re.compile(r"(?<=[\u1780-\u17FF])\s+(?=[\u1780-\u17FF])")


def _extract_image_and_text(sample: dict, *, strip_khmer_spaces: bool = False) -> tuple[object | None, str]:
    image = sample.get("image") or sample.get("img")
    text = (
        sample.get("text")
        or sample.get("label")
        or sample.get("sentence")
        or sample.get("transcription")
        or ""
    )
    if not isinstance(text, str):
        text = str(text)
    # Collapse tabs/newlines so label files stay clean TSV (filename\ttext).
    text = " ".join(text.split()).strip()
    if strip_khmer_spaces:
        text = _KHMER_SPACE_RE.sub("", text)
    return image, text


def _next_prefix_index(labels_file: Path, prefix_tag: str) -> int:
    if not labels_file.exists():
        return 0
    pattern = re.compile(rf"^(?:[^/\t]+/)?{re.escape(prefix_tag)}_(\d+)\.png\t")
    max_idx = -1
    for line in labels_file.read_text(encoding="utf-8").splitlines():
        match = pattern.match(line)
        if match:
            max_idx = max(max_idx, int(match.group(1)))
    return max_idx + 1


def _write_lines(labels_file: Path, lines: list[str], *, append: bool) -> None:
    if not lines and append:
        return
    payload = "\n".join(lines) + ("\n" if lines else "")
    if append and labels_file.exists():
        existing = labels_file.read_text(encoding="utf-8")
        sep = "" if (not existing or existing.endswith("\n")) else "\n"
        labels_file.write_text(existing + sep + payload, encoding="utf-8")
    else:
        labels_file.write_text(payload, encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Download a Khmer+English OCR subset from Hugging Face (streaming)."
    )
    parser.add_argument("--dataset", default=DEFAULT_DATASET)
    parser.add_argument("--split", default="train")
    parser.add_argument("--prefix", default="hf", help="Filename prefix to avoid collisions across sources.")
    parser.add_argument("--subdir", default="", help="Optional subfolder under data/images/ (e.g., printed_62k).")
    parser.add_argument("--train-limit", type=int, default=5000)
    parser.add_argument("--val-limit", type=int, default=500)
    parser.add_argument("--max-len", type=int, default=64, help="Skip very long text lines.")
    parser.add_argument("--skip", type=int, default=0, help="Skip the first N streamed rows.")
    parser.add_argument("--append", action="store_true", help="Append to existing train/val label files.")
    parser.add_argument(
        "--strip-khmer-spaces",
        action="store_true",
        help="Remove spaces between consecutive Khmer characters (keeps Khmer-Latin spaces).",
    )
    args = parser.parse_args()

    try:
        from datasets import load_dataset
    except ImportError as exc:
        raise SystemExit(
            "Install Hugging Face datasets first: pip install datasets"
        ) from exc

    target_images_dir = IMAGES_DIR / args.subdir if args.subdir else IMAGES_DIR
    target_images_dir.mkdir(parents=True, exist_ok=True)
    stream = load_dataset(args.dataset, split=args.split, streaming=True)

    train_tag = f"{args.prefix}_train"
    val_tag = f"{args.prefix}_val"
    train_offset = _next_prefix_index(TRAIN_LABELS, train_tag) if args.append else 0
    val_offset = _next_prefix_index(VAL_LABELS, val_tag) if args.append else 0

    train_lines: list[str] = []
    val_lines: list[str] = []
    target_total = args.train_limit + args.val_limit

    for idx, sample in enumerate(stream):
        if idx < args.skip:
            continue
        if len(train_lines) + len(val_lines) >= target_total:
            break

        image, text = _extract_image_and_text(sample, strip_khmer_spaces=args.strip_khmer_spaces)
        if image is None or not text or len(text) > args.max_len:
            continue

        is_val = len(val_lines) < args.val_limit and ((idx - args.skip) % 10 == 0)
        if not is_val and len(train_lines) >= args.train_limit:
            if len(val_lines) < args.val_limit:
                is_val = True
            else:
                break

        if is_val:
            filename = f"{val_tag}_{val_offset + len(val_lines):05d}.png"
        else:
            filename = f"{train_tag}_{train_offset + len(train_lines):05d}.png"

        image.convert("L").save(target_images_dir / filename)
        rel_path = f"{args.subdir}/{filename}" if args.subdir else filename
        entry = f"{rel_path}\t{text}"

        if is_val:
            val_lines.append(entry)
        else:
            train_lines.append(entry)

        total_done = len(train_lines) + len(val_lines)
        if total_done % 500 == 0:
            print(f"Saved {total_done}/{target_total} (train={len(train_lines)}, val={len(val_lines)})")

    _write_lines(TRAIN_LABELS, train_lines, append=args.append)
    _write_lines(VAL_LABELS, val_lines, append=args.append)
    mode = "Appended" if args.append else "Saved"
    print(f"Done! {mode} train={len(train_lines)} -> {TRAIN_LABELS}, val={len(val_lines)} -> {VAL_LABELS}")


if __name__ == "__main__":
    main()
