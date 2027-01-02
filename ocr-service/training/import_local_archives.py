"""Import user-provided OCR archives without inventing transcription labels.

The name-matching archive contains 30 labeled rows and three image variants per
Khmer/Latin name. All variants of a row stay in the same train/validation split.
The larger image-only archive is staged under data/images but is not added to
the supervised label files until ground-truth transcriptions are supplied.
"""

from __future__ import annotations

import argparse
import csv
import io
import re
import zipfile
from pathlib import Path, PurePosixPath

from PIL import Image

SERVICE_ROOT = Path(__file__).resolve().parent.parent
IMAGES_DIR = SERVICE_ROOT / "data" / "images"
TRAIN_LABELS = SERVICE_ROOT / "data" / "train_labels.txt"
VAL_LABELS = SERVICE_ROOT / "data" / "val_labels.txt"

NAME_FOLDERS = {"images_clean", "images_clean_48px", "images_raw"}
UNLABELED_FOLDERS = {"printed_62k", "synthetic_1m"}
SAFE_COMPONENT = re.compile(r"^[A-Za-z0-9_.-]+$")
MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 20_000_000


def image_member(name: str, folders: set[str]) -> Path:
    path = PurePosixPath(name)
    if (
        len(path.parts) != 2
        or path.parts[0] not in folders
        or not SAFE_COMPONENT.fullmatch(path.parts[1])
        or path.suffix.lower() != ".png"
        or "\\" in name
    ):
        raise ValueError(f"Unexpected archive image path: {name}")
    return Path(*path.parts)


def copy_png(archive: zipfile.ZipFile, member: str, destination: Path) -> None:
    info = archive.getinfo(member)
    if info.file_size > MAX_FILE_BYTES:
        raise ValueError(f"Image exceeds 10 MB: {member}")
    image = archive.read(info)
    if not image.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError(f"Invalid PNG signature: {member}")
    with Image.open(io.BytesIO(image)) as opened:
        if opened.format != "PNG" or opened.width * opened.height > MAX_PIXELS:
            raise ValueError(f"Invalid or oversized image: {member}")
        opened.verify()
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists():
        if destination.read_bytes() != image:
            raise ValueError(f"Existing image differs from archive: {destination}")
    else:
        destination.write_bytes(image)


def read_labels(path: Path) -> dict[str, str]:
    labels: dict[str, str] = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8").splitlines():
            if "\t" not in line:
                raise ValueError(f"Malformed label entry in {path}")
            image_path, label = line.split("\t", 1)
            if image_path in labels and labels[image_path] != label:
                raise ValueError(f"Conflicting label for {image_path}")
            labels[image_path] = label
    return labels


def write_labels(path: Path, labels: dict[str, str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        "".join(f"{image_path}\t{label}\n" for image_path, label in labels.items()),
        encoding="utf-8",
    )


def import_names(archive_path: Path) -> tuple[int, int]:
    train = read_labels(TRAIN_LABELS)
    val = read_labels(VAL_LABELS)
    columns = (
        ("kh_image_clean", "khmer_name"),
        ("la_image_clean", "latin_name"),
        ("kh_image_48px", "khmer_name"),
        ("la_image_48px", "latin_name"),
        ("kh_image_raw", "khmer_name"),
        ("la_image_raw", "latin_name"),
    )
    with zipfile.ZipFile(archive_path) as archive:
        rows = list(csv.DictReader(io.TextIOWrapper(archive.open("labels.csv"), encoding="utf-8-sig")))
        if not rows:
            raise ValueError("The name archive has no labeled rows.")
        seen_rows: set[int] = set()
        pending: list[tuple[str, str, str]] = []
        for row in rows:
            row_index = int(row["row_index"])
            if row_index in seen_rows:
                raise ValueError(f"Duplicate row index: {row_index}")
            seen_rows.add(row_index)
            split = "val" if row_index % 5 == 0 else "train"
            for image_column, label_column in columns:
                member = row[image_column]
                image_member(member, NAME_FOLDERS)
                label = row[label_column].strip()
                if not label or "\t" in label or "\n" in label:
                    raise ValueError(f"Missing or malformed label at row {row_index}")
                relative_path = f"name_matching/{member}"
                if relative_path in (val if split == "train" else train):
                    raise ValueError(f"Cross-split image collision: {relative_path}")
                existing = (train if split == "train" else val).get(relative_path)
                if existing is not None and existing != label:
                    raise ValueError(f"Conflicting label for {relative_path}")
                pending.append((split, member, label))

        for split, member, label in pending:
            relative_path = f"name_matching/{member}"
            copy_png(archive, member, IMAGES_DIR / relative_path)
            (train if split == "train" else val)[relative_path] = label

    write_labels(TRAIN_LABELS, train)
    write_labels(VAL_LABELS, val)
    return sum(split == "train" for split, _, _ in pending), sum(split == "val" for split, _, _ in pending)


def import_unlabeled(archive_path: Path) -> int:
    with zipfile.ZipFile(archive_path) as archive:
        members = [info.filename for info in archive.infolist() if not info.is_dir()]
        if len(members) != len(set(members)):
            raise ValueError("Duplicate paths in image-only archive.")
        for member in members:
            image_member(member, UNLABELED_FOLDERS)
        for member in members:
            copy_png(archive, member, IMAGES_DIR / member)
    return len(members)


def main() -> None:
    parser = argparse.ArgumentParser(description="Import local OCR image archives.")
    parser.add_argument("--name-splits", type=Path, required=True)
    parser.add_argument("--image-only", type=Path, required=True)
    args = parser.parse_args()
    train_count, val_count = import_names(args.name_splits)
    unlabeled_count = import_unlabeled(args.image_only)
    print(f"Imported {train_count} train and {val_count} validation labeled name images.")
    print(f"Staged {unlabeled_count} unlabeled images; excluded from supervised training.")


if __name__ == "__main__":
    main()
