#!/usr/bin/env python3
"""Validate dataset structure, label consistency, duplicates, and cross-split leakage (T320)."""

from __future__ import annotations

import csv
import sys
from collections import Counter
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent
SPLITS_DIR = DATA_DIR / "splits"
SAMPLES_DIR = DATA_DIR / "samples"

SPLIT_REQUIRED_COLS = [
    "pair_id",
    "name_a",
    "name_b",
    "script_pair",
    "label",
    "case_type",
    "split",
    "notes",
]
VALID_SCRIPT_PAIRS = {"kh-kh", "la-la", "kh-la"}
VALID_LABELS = {"0", "1", "-1"}


def load_csv(path: Path) -> tuple[list[str], list[dict[str, str]]]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        return list(reader.fieldnames or []), list(reader)


def validate_splits() -> list[str]:
    errors: list[str] = []
    seen_pair_ids: set[str] = set()
    split_unordered_pairs: dict[str, set[tuple[tuple[str, str], str]]] = {}
    split_entities: dict[str, set[str]] = {}
    pair_labels: dict[tuple[tuple[str, str], str], set[str]] = {}

    for split_name in ("train", "val", "test"):
        path = SPLITS_DIR / f"{split_name}.csv"
        if not path.exists():
            errors.append(f"Missing split file: {path}")
            continue

        cols, rows = load_csv(path)
        missing_cols = [c for c in SPLIT_REQUIRED_COLS if c not in cols]
        if missing_cols:
            errors.append(f"{path.name}: missing columns {missing_cols}")
            continue

        unordered_set: set[tuple[tuple[str, str], str]] = set()
        entity_set: set[str] = set()
        label_counts: Counter[str] = Counter()
        script_counts: Counter[str] = Counter()

        for idx, row in enumerate(rows, start=2):
            pid = row["pair_id"].strip()
            name_a = row["name_a"].strip()
            name_b = row["name_b"].strip()
            sp = row["script_pair"].strip()
            lbl = row["label"].strip()
            row_split = row["split"].strip()

            if not pid:
                errors.append(f"{path.name}:{idx}: empty pair_id")
            elif pid in seen_pair_ids:
                errors.append(f"{path.name}:{idx}: duplicate pair_id '{pid}'")
            seen_pair_ids.add(pid)

            if not name_a or not name_b:
                errors.append(f"{path.name}:{idx}: empty name_a or name_b")
            if sp not in VALID_SCRIPT_PAIRS:
                errors.append(f"{path.name}:{idx}: invalid script_pair '{sp}'")
            if lbl not in VALID_LABELS:
                errors.append(f"{path.name}:{idx}: invalid label '{lbl}'")
            if row_split != split_name:
                errors.append(f"{path.name}:{idx}: split column '{row_split}' != '{split_name}'")

            norm_pair = tuple(sorted([name_a.lower(), name_b.lower()]))
            key = ((norm_pair[0], norm_pair[1]), sp)
            if key in unordered_set:
                errors.append(f"{path.name}:{idx}: duplicate unordered pair ({name_a!r}, {name_b!r}, {sp})")
            unordered_set.add(key)
            pair_labels.setdefault(key, set()).add(lbl)
            entity_set.add(name_a.lower())
            entity_set.add(name_b.lower())

            label_counts[lbl] += 1
            script_counts[sp] += 1

        split_unordered_pairs[split_name] = unordered_set
        split_entities[split_name] = entity_set
        print(
            f"[OK] {path.name}: {len(rows)} rows | labels={dict(label_counts)} | scripts={dict(script_counts)}"
        )

    for key, lbls in pair_labels.items():
        if len(lbls) > 1:
            errors.append(f"Conflicting labels {sorted(lbls)} for pair {key}")

    for a, b in (("train", "val"), ("train", "test"), ("val", "test")):
        if a in split_unordered_pairs and b in split_unordered_pairs:
            overlap = split_unordered_pairs[a] & split_unordered_pairs[b]
            if overlap:
                errors.append(f"Cross-split pair leakage between {a} and {b}: {len(overlap)} overlapping pair(s)")
        if a in split_entities and b in split_entities:
            ent_overlap = split_entities[a] & split_entities[b]
            if ent_overlap:
                errors.append(
                    f"Cross-split entity leakage between {a} and {b}: {len(ent_overlap)} shared name(s) {sorted(ent_overlap)[:5]}"
                )

    return errors


def validate_fictional_samples() -> list[str]:
    errors: list[str] = []
    path = SAMPLES_DIR / "fictional_pairs.csv"
    if not path.exists():
        return [f"Missing sample file: {path}"]

    cols, rows = load_csv(path)
    required = {
        "pair_id",
        "left_full_name_kh",
        "right_full_name_kh",
        "left_full_name_en",
        "right_full_name_en",
        "label",
    }
    missing = sorted(required - set(cols))
    if missing:
        return [f"{path.name}: missing columns {missing}"]

    seen_ids: set[str] = set()
    labels: Counter[str] = Counter()
    for idx, row in enumerate(rows, start=2):
        pid = row["pair_id"].strip()
        if not pid or pid in seen_ids:
            errors.append(f"{path.name}:{idx}: invalid or duplicate pair_id '{pid}'")
        seen_ids.add(pid)
        lbl = row["label"].strip()
        if lbl not in VALID_LABELS:
            errors.append(f"{path.name}:{idx}: invalid label '{lbl}'")
        labels[lbl] += 1

    print(f"[OK] {path.name}: {len(rows)} rows | labels={dict(labels)}")
    return errors


def main() -> int:
    errors = validate_splits() + validate_fictional_samples()
    if errors:
        print("\n[FAIL] Dataset validation errors:")
        for err in errors:
            print(f"  - {err}")
        return 1
    print("\n[PASS] All dataset splits and samples passed validation with 0 duplicates and 0 leakage.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
