# T35 - Preliminary Evaluation Summary

## Purpose
Summarize the current baseline name-matching evaluation using T34 artifacts. This is a **preliminary, synthetic-data-based** evaluation for development guidance only.

## Evidence Base
- Baseline: `matching-algorithm/name_similarity.py::compare_names` (normalized Levenshtein; Khmer-Latin only for exact `KHMER_VARIANTS` dictionary hit, else unavailable).
- Primary artifacts: `test/T34_baseline/T34_baseline_report.md`, `test/T34_baseline/T34_baseline_summary.json`, `test/T34_baseline/T34_baseline_results.csv`.
- Datasets: `data/samples/fictional_pairs.csv` (52 fictional pairs × 3 modes = 156 rows) and `data/splits/test.csv` (585 rows, as-is).
- Protocol: thresholds 70/80/85/90; default 80; label `-1` uncertain excluded from binary Precision/Recall/F1/confusion matrix.

## Preliminary Results (Default Threshold 80)

| Scope | Total | Excl -1 | Binary eval | TP | FP | TN | FN | Unavailable | Unavail rate | Precision | Recall | F1 | Acc (excl unavail) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Overall | 741 | 12 | 448 | 147 | 34 | 197 | 70 | 281 | 38.55% | 0.8122 | 0.6774 | 0.7387 | 0.7679 |
| Fictional pairs | 156 | 12 | 102 | 49 | 34 | 13 | 6 | 42 | 29.17% | 0.5904 | 0.8909 | 0.7101 | 0.6078 |
| Splits test (as-is) | 585 | 0 | 346 | 98 | 0 | 184 | 64 | 239 | 40.85% | 1.0000 | 0.6049 | 0.7538 | 0.8150 |

### Mode/Dataset Observations (T=80)
| Dataset/Mode | Rows | Excl -1 | Precision | Recall | F1 | Unavail rate |
|---|---:|---:|---:|---:|---:|---:|
| Fictional `khmer-khmer` | 52 | 4 | 0.6053 | 0.8846 | 0.7188 | 0.00% |
| Fictional `khmer-latin` | 52 | 4 | 0.7500 | 1.0000 | 0.8571 | 87.50% |
| Fictional `latin-latin` | 52 | 4 | 0.5610 | 0.8846 | 0.6866 | 0.00% |
| Splits `as-is` | 585 | 0 | 1.0000 | 0.6049 | 0.7538 | 40.85% |

## Key Findings
- **Cross-script coverage is the main gap**: Khmer-Latin rows are mostly unavailable because the baseline only handles exact `KHMER_VARIANTS` dictionary hits (3 entries). The fictional Khmer-Latin F1 appears high but covers only 6 binary-evaluated rows.
- **Precision/recall tradeoff is threshold-sensitive**: overall at T=70 P/R/F1=0.7711/0.7143/0.7416; at T=90 P/R/F1=0.8444/0.5253/0.6477.
- **Same-script false positives occur on similar different-person names**: fictional same-script modes show high recall but low precision, indicating character similarity alone is insufficient for identity decisions.
- **Order/format and Khmer spelling variants cause false negatives**: T34 report shows name-order and some Khmer spelling/script variants missed at T=80.
- **Uncertain cases require adjudication**: 12 `-1` rows were excluded from binary metrics and must be handled by a review workflow, not forced binary scoring.

## Limitations / Data Caveat
- **Synthetic/fictional data only for the T53/fictional portion**; splits test is an existing benchmark split but still not a real-world production distribution.
- **No real-world accuracy claim**: these metrics must **not** be interpreted as real-world accuracy, production readiness, or identity-matching performance on live Cambodian records.
- **No identity evidence**: baseline ignores DOB, ID numbers, gender, province, phone, source, and conflict rules.
- **Character-level only**: normalized Levenshtein does not model Khmer phonology, romanization variation, OCR noise, or transliteration quality.
- **Small/imbalanced evaluated subsets after exclusions/unavailable**: especially Khmer-Latin, where unavailable dominates.

## Recommendation
Use this report only as a baseline checkpoint. Before any real-world claim, evaluate on a larger authorized/labeled real-world or representative dataset with fixed splits, adjudication for uncertain cases, cross-script romanization coverage, identity-attribute rules, and error analysis by case type.