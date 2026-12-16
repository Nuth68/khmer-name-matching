# T321 AI Evaluation Report

Evaluation used the existing `matching-algorithm/run_baseline_eval.py` without
retraining or modifying frozen data. It evaluated 156 fictional-pair mode
comparisons plus 585 held-out test rows (741 total), with 12 uncertain labels
reported separately.

| Threshold | TP | FP | TN | FN | Unavailable | Precision | Recall | F1 | Accuracy* |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 70 | 155 | 46 | 184 | 62 | 282 (38.68%) | 0.7711 | 0.7143 | 0.7416 | 0.7584 |
| 80 | 147 | 34 | 196 | 70 | 282 (38.68%) | 0.8122 | 0.6774 | 0.7387 | 0.7673 |
| 85 | 141 | 26 | 204 | 76 | 282 (38.68%) | 0.8443 | 0.6498 | 0.7344 | 0.7718 |
| 90 | 114 | 21 | 209 | 103 | 282 (38.68%) | 0.8444 | 0.5253 | 0.6477 | 0.7226 |

`*` Accuracy excludes unavailable scores. Unavailable results are not coerced
to zero; they are counted in their own denominator and excluded from binary
metrics. At threshold 80 the fictional difficult-pair set includes false
positives, including similar names with differing identity attributes. This
confirms that scores must remain review signals and must never auto-merge.

Model artifact: `matching-algorithm/models/xgb_name_matcher.joblib`; SHA-256
`79d4c9bb4ecb0dc37182a74ced63755bfc1d1dd0138914fa2e68e5e6c84a5c21`. No
approved operational threshold was selected by this diagnostic comparison.
