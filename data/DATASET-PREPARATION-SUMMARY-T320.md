# T320 — Dataset Preparation Summary (W4-11)

**Task:** T320 (W4-11 — Improve Training Dataset)  
**Owner:** YI MONIROM (with THOU LAIHENG)  
**Date:** 2026-12-14  

## 1. Dataset Inventory (Validated)

| Dataset | Rows | Labels (`1` / `0` / `-1`) | Script Pairs (`kh-la` / `kh-kh` / `la-la`) | Notes |
|---|---:|---|---|---|
| `data/splits/train.csv` | **2,826** | `1,392` / `1,434` / `0` | `1,132` / `867` / `827` | Expanded +120 curated fictional pairs (hard negatives, honorifics, diacritics, swapped orders). |
| `data/splits/val.csv` | **592** | `287` / `305` / `0` | `224` / `187` / `181` | Expanded +24 curated fictional pairs for hyperparameter & threshold tuning. |
| `data/splits/test.csv` | **585** | `289` / `296` / `0` | `239` / `171` / `175` | Frozen benchmark split (unchanged for fair T34 vs T366 regression comparison). |
| `data/samples/fictional_pairs.csv` | **52** | `26` / `22` / `4` | 3 modes per pair (156 eval rows) | Includes 4 `-1` uncertain cases excluded from binary metrics. |

## 2. Quality & Leakage Checks (`data/validate_dataset.py`)

- **Duplicate check:** 0 duplicate `pair_id`s and 0 duplicate unordered `(name_a, name_b, script_pair)` pairs within any split.
- **Cross-split leakage check:** 0 overlapping pairs between `train`, `val`, and `test`.
- **Encoding & schema:** All files validated as UTF-8 preserving Khmer Unicode combining marks.
- **Data safety:** All newly added pairs and `data/samples/crud_search_candidate_fixtures.json` are 100% synthetic/fictional (no real-person PII).

## 3. Repeatable Validation & Retraining Commands

```bash
# 1. Validate splits & samples
matching-algorithm/.venv/bin/python data/validate_dataset.py

# 2. Retrain & evaluate Hybrid XGBoost on expanded train/val
matching-algorithm/.venv/bin/python matching-algorithm/train_xgboost.py

# 3. Run Python unit & API tests
matching-algorithm/.venv/bin/python -m unittest discover -s matching-algorithm -p "test_*.py"
```

## 4. Limitations

- Expanded pairs are synthetic/fictional and cover common Cambodian naming patterns; they do not replace authorized production-distribution evaluation before live deployment.
- Uncertain (`-1`) pairs in `fictional_pairs.csv` require human adjudication and must never be forced into binary match/non-match training.
