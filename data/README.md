# K-ID Name Matching Dataset (`data/`)

This directory contains schemas, fictional/authorized-safe sample fixtures, versioned train/val/test splits, and dataset validation tools for Khmer–Latin name matching.

## Files

| Path | Purpose |
|---|---|
| `README.md` | Schema, label definitions, and validation instructions. |
| `DATASET-PREPARATION-SUMMARY-T320.md` | T320 dataset preparation summary, split counts, and limitations. |
| `validate_dataset.py` | Automated validator checking schema, labels, duplicates, and cross-split leakage. |
| `schema/pairwise_schema.json` | Machine-readable pairwise schema. |
| `samples/sample_pairs.csv` | Small pairwise sample (8 rows). |
| `samples/fictional_pairs.csv` | Fictional benchmark pairs (52 pairs; includes `-1` uncertain cases). |
| `samples/crud_search_candidate_fixtures.json` | Repeatable fictional CRUD, search, and duplicate-candidate fixtures. |
| `splits/train.csv` | Training split (2,826 pairs, binary `0`/`1`). |
| `splits/val.csv` | Validation split (592 pairs, binary `0`/`1`). |
| `splits/test.csv` | Frozen evaluation split (585 pairs, binary `0`/`1`). |

## Match / Non-Match Labels

| Label | Value | Meaning | Metrics |
|---|---:|---|---|
| `non_match` | `0` | Different people. | Negative class. |
| `match` | `1` | Same person despite name/script/phonetic/format variants. | Positive class. |
| `uncertain` | `-1` | Insufficient evidence. | Exclude/adjudicate before binary P/R/F1/confusion matrix. |

## Validation

```bash
matching-algorithm/.venv/bin/python data/validate_dataset.py
```
