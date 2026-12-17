#!/usr/bin/env python3
"""Generate reproducible ML dataset statistics and SHA-256 checksums (T369 / W5-11)."""

from __future__ import annotations

import csv
import hashlib
import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent
SPLITS_DIR = DATA_DIR / "splits"
SAMPLES_DIR = DATA_DIR / "samples"
STATS_JSON_PATH = DATA_DIR / "dataset_stats_t369.json"
STATS_MD_PATH = DATA_DIR / "DATASET_STATISTICS_T369.md"


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_csv(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def main() -> None:
    split_stats: dict[str, dict] = {}
    split_entities: dict[str, set[str]] = {}

    for split_name in ("train", "val", "test"):
        path = SPLITS_DIR / f"{split_name}.csv"
        rows = load_csv(path)
        entities = {r["name_a"].strip().lower() for r in rows} | {
            r["name_b"].strip().lower() for r in rows
        }
        split_entities[split_name] = entities
        labels = dict(sorted(Counter(r["label"].strip() for r in rows).items()))
        scripts = dict(sorted(Counter(r["script_pair"].strip() for r in rows).items()))
        case_types = dict(sorted(Counter(r["case_type"].strip() for r in rows).items()))

        split_stats[split_name] = {
            "file": str(path.relative_to(DATA_DIR.parent)),
            "rows": len(rows),
            "unique_entities": len(entities),
            "positive_ratio": round(int(labels.get("1", 0)) / max(len(rows), 1), 4),
            "labels": labels,
            "script_pairs": scripts,
            "case_types": case_types,
            "sha256": sha256_file(path),
        }

    entity_overlap = {
        "train_val": len(split_entities["train"] & split_entities["val"]),
        "train_test": len(split_entities["train"] & split_entities["test"]),
        "val_test": len(split_entities["val"] & split_entities["test"]),
    }

    # Verify/sync test.json with test.csv
    test_rows = load_csv(SPLITS_DIR / "test.csv")
    test_json_path = SPLITS_DIR / "test.json"
    test_json_path.write_text(json.dumps(test_rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    fictional_path = SAMPLES_DIR / "fictional_pairs.csv"
    fictional_rows = load_csv(fictional_path)

    payload = {
        "task": "T369",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total_split_rows": sum(s["rows"] for s in split_stats.values()),
        "entity_overlap": entity_overlap,
        "splits": split_stats,
        "fictional_benchmark": {
            "file": str(fictional_path.relative_to(DATA_DIR.parent)),
            "rows": len(fictional_rows),
            "labels": dict(sorted(Counter(r["label"].strip() for r in fictional_rows).items())),
            "sha256": sha256_file(fictional_path),
        },
        "test_json_sha256": sha256_file(test_json_path),
    }

    STATS_JSON_PATH.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")

    lines = [
        "# T369 — Machine Learning Dataset Statistics (W5-11)",
        "",
        f"**Generated:** {payload['generated_at']}  ",
        f"**Total Split Rows:** {payload['total_split_rows']} (`train` / `val` / `test`)  ",
        f"**Cross-Split Entity Overlap:** `train∩val={entity_overlap['train_val']}`, `train∩test={entity_overlap['train_test']}`, `val∩test={entity_overlap['val_test']}`",
        "",
        "## 1. Split Summary & Checksums",
        "",
        "| Split | Rows | Positive (`1`) | Negative (`0`) | Pos Ratio | Unique Names | SHA-256 (prefix) |",
        "|---|---:|---:|---:|---:|---:|---|",
    ]
    for name in ("train", "val", "test"):
        s = split_stats[name]
        lines.append(
            f"| `{name}` | {s['rows']} | {s['labels'].get('1', 0)} | {s['labels'].get('0', 0)} | {s['positive_ratio']:.2%} | {s['unique_entities']} | `{s['sha256'][:12]}` |"
        )

    lines.extend(
        [
            "",
            "## 2. Script Pair & Case Type Coverage",
            "",
            "| Split | `kh-la` | `kh-kh` | `la-la` | `hard_negative` | `order_or_format` | `transliteration` | `romanisation_variant` | `phonetic_variant` | `easy_negative` |",
            "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for name in ("train", "val", "test"):
        sp = split_stats[name]["script_pairs"]
        ct = split_stats[name]["case_types"]
        lines.append(
            f"| `{name}` | {sp.get('kh-la', 0)} | {sp.get('kh-kh', 0)} | {sp.get('la-la', 0)} | "
            f"{ct.get('hard_negative', 0)} | {ct.get('order_or_format', 0)} | {ct.get('transliteration', 0)} | "
            f"{ct.get('romanisation_variant', 0)} | {ct.get('phonetic_variant', 0)} | {ct.get('easy_negative', 0)} |"
        )

    lines.extend(
        [
            "",
            "## 3. Verification Commands",
            "",
            "```bash",
            "matching-algorithm/.venv/bin/python data/validate_dataset.py",
            "matching-algorithm/.venv/bin/python data/generate_dataset_stats.py",
            "```",
            "",
        ]
    )
    STATS_MD_PATH.write_text("\n".join(lines), encoding="utf-8")
    print(f"Generated {STATS_JSON_PATH.name} and {STATS_MD_PATH.name} (overlap={entity_overlap})")


if __name__ == "__main__":
    main()
