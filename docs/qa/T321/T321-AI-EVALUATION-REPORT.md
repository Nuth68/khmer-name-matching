# T321 AI Evaluation Report

The corrective evaluation tested commit `5275260f60e097b39b3647706c2078193885ec25`
without retraining or modifying frozen data. The existing artifact was
fingerprinted, but the runtime probe was blocked because `joblib`, `numpy`,
`scikit-learn` and `xgboost` are not installed. Results are therefore baseline/
fallback results, not verified XGBoost performance. It evaluated 156
fictional-pair mode comparisons plus 585 held-out test rows (741 total), with
12 uncertain labels reported separately.

| Threshold | TP | FP | TN | FN | Unavailable | Precision | Recall | F1 | Accuracy* |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 30 | 180 | 143 | 87 | 37 | 282 (38.68%) | 0.5573 | 0.8295 | 0.6667 | 0.5973 |
| 50 | 169 | 85 | 145 | 48 | 282 (38.68%) | 0.6654 | 0.7788 | 0.7176 | 0.7025 |
| 70 | 155 | 46 | 184 | 62 | 282 (38.68%) | 0.7711 | 0.7143 | 0.7416 | 0.7584 |
| 80 | 147 | 34 | 196 | 70 | 282 (38.68%) | 0.8122 | 0.6774 | 0.7387 | 0.7673 |
| 85 | 141 | 26 | 204 | 76 | 282 (38.68%) | 0.8443 | 0.6498 | 0.7344 | 0.7718 |
| 90 | 114 | 21 | 209 | 103 | 282 (38.68%) | 0.8444 | 0.5253 | 0.6477 | 0.7226 |

`*` Accuracy excludes unavailable scores. Unavailable results are not coerced
to zero; they are counted in their own denominator and excluded from binary
metrics. At threshold 80 the fictional difficult-pair set includes false
positives, including similar names with differing identity attributes. This
confirms that scores must remain review signals and must never auto-merge.

At threshold 80, the false-positive rate is 0.1478 and false-negative rate is
0.3226. Method distribution across the 741 evaluated rows is: Levenshtein 450,
dictionary-assisted Levenshtein 7, unavailable 284. Script-pair distribution
is `la-la` 227, `kh-kh` 223 and `kh-la` 291. The unavailable method count is
kept separate from binary metrics.

Model artifact: `matching-algorithm/models/xgb_name_matcher.joblib`; SHA-256
`79d4c9bb4ecb0dc37182a74ced63755bfc1d1dd0138914fa2e68e5e6c84a5c21`. The
latest run records dataset SHA-256 values and full method distributions in
`summary.json`. No approved operational threshold was selected by this
diagnostic comparison.
