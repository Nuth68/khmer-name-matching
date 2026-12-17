# T321 AI Evaluation Report

Evaluation commit: `c9a237cd74d9b6eae9f3ab349089a49bf90d6059`. No model,
training data or frozen evaluation data was changed. The trained model loaded
successfully: `xgb_name_matcher.joblib`, SHA-256
`79d4c9bb4ecb0dc37182a74ced63755bfc1d1dd0138914fa2e68e5e6c84a5c21`.

Dataset hashes: `train` cfe0bfca98dde5222a606524e4c48d9745cbf98b12991d4f7772765280c68185;
`val` c9e0d1b80db0beb19ac294ce8a86dc7459f01d687f3d5697edb70916e8a2e454;
`test` 84e35cf0a7ad5a29803f5a8ea616d72b30e91a3d6ccb9332fb0ba42493a38465;
`fictional_pairs` 08cc6df2de0bd2706489a293db6cedd37d0620831e78e8531d4620691b023a76.

Dataset sizes and method distributions are separate: validation 592 rows,
held-out test 585 rows, fictional 156 rows (52 pairs × 3 script modes), for
**1,333 evaluation rows**. There are 1,321 binary-labelled observations and
12 uncertain fictional observations. Validation: 592 hybrid-XGBoost. Held-out:
585 hybrid-XGBoost. Fictional: 149 hybrid-XGBoost and 7 dictionary-assisted
Levenshtein. Total: **1,326 hybrid-XGBoost and 7 dictionary-assisted
Levenshtein**.
Uncertain labels are excluded from binary metrics and reported separately;
unavailable comparisons are retained as their own count.

## Metrics by dataset and diagnostic threshold

Columns: TP, FP, TN, FN, accuracy, precision, recall, F1, FPR, FNR,
unavailable, uncertain-excluded. No threshold is approved operationally.

| Dataset | T | TP | FP | TN | FN | Acc | Prec | Rec | F1 | FPR | FNR | Unavail | Uncertain |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Validation | 30 | 282 | 1 | 304 | 5 | .9899 | .9965 | .9826 | .9895 | .0033 | .0174 | 0 | 0 |
| Validation | 50 | 277 | 0 | 305 | 10 | .9831 | 1.0000 | .9652 | .9823 | .0000 | .0348 | 0 | 0 |
| Validation | 70 | 269 | 0 | 305 | 18 | .9696 | 1.0000 | .9373 | .9676 | .0000 | .0627 | 0 | 0 |
| Validation | 80 | 264 | 0 | 305 | 23 | .9611 | 1.0000 | .9199 | .9583 | .0000 | .0801 | 0 | 0 |
| Validation | 85 | 257 | 0 | 305 | 30 | .9493 | 1.0000 | .8955 | .9449 | .0000 | .1045 | 0 | 0 |
| Validation | 90 | 250 | 0 | 305 | 37 | .9375 | 1.0000 | .8711 | .9311 | .0000 | .1289 | 0 | 0 |
| Held-out test | 30 | 286 | 5 | 291 | 3 | .9863 | .9828 | .9896 | .9862 | .0169 | .0104 | 0 | 0 |
| Held-out test | 50 | 284 | 3 | 293 | 5 | .9863 | .9895 | .9827 | .9861 | .0101 | .0173 | 0 | 0 |
| Held-out test | 70 | 279 | 2 | 294 | 10 | .9795 | .9929 | .9654 | .9789 | .0068 | .0346 | 0 | 0 |
| Held-out test | 80 | 275 | 2 | 294 | 14 | .9726 | .9928 | .9516 | .9717 | .0068 | .0484 | 0 | 0 |
| Held-out test | 85 | 271 | 1 | 295 | 18 | .9675 | .9963 | .9377 | .9661 | .0034 | .0623 | 0 | 0 |
| Held-out test | 90 | 268 | 0 | 296 | 21 | .9641 | 1.0000 | .9273 | .9623 | .0000 | .0727 | 0 | 0 |
| Fictional | 30 | 73 | 46 | 20 | 5 | .6458 | .6134 | .9359 | .7411 | .6970 | .0641 | 0 | 12 |
| Fictional | 50 | 73 | 42 | 24 | 5 | .6736 | .6348 | .9359 | .7565 | .6364 | .0641 | 0 | 12 |
| Fictional | 70 | 72 | 38 | 28 | 6 | .6944 | .6545 | .9231 | .7660 | .5758 | .0769 | 0 | 12 |
| Fictional | 80 | 70 | 34 | 32 | 8 | .7083 | .6731 | .8974 | .7692 | .5152 | .1026 | 0 | 12 |
| Fictional | 85 | 67 | 32 | 34 | 11 | .7014 | .6768 | .8590 | .7571 | .4848 | .1410 | 0 | 12 |
| Fictional | 90 | 63 | 31 | 35 | 15 | .6806 | .6702 | .8077 | .7326 | .4697 | .1923 | 0 | 12 |

Validation and held-out performance is much higher than the difficult fictional
set because it intentionally contains similar names with conflicting identity
attributes and difficult romanisation/order variants. The three script
representations of each fictional pair are correlated observations, not
independent people. Similarity remains review evidence only; it never confirms
identity or permits automatic merging.

Local and Docker NLP regression both recorded 24/25 PASS. The shared failure is
the null-versus-zero assertion. The approved contract requires unavailable to
be `null`, not genuine zero; align implementation/test and rerun.

Script-specific F1/FPR/FNR values are shown below as
`threshold:F1/FPR/FNR`:

| Dataset/script | Diagnostic thresholds 30, 50, 70, 80, 85, 90 |
|---|---|
| Validation kh-kh | 30:1.0000/0.0000/0.0000; 50:1.0000/0.0000/0.0000; 70:1.0000/0.0000/0.0000; 80:1.0000/0.0000/0.0000; 85:1.0000/0.0000/0.0000; 90:1.0000/0.0000/0.0000 |
| Validation la-la | 30:.9872/.0097/.0128; 50:.9935/.0000/.0128; 70:.9870/.0000/.0256; 80:.9870/.0000/.0256; 85:.9804/.0000/.0385; 90:.9737/.0000/.0513 |
| Validation kh-la | 30:.9828/.0000/.0339; 50:.9604/.0000/.0763; 70:.9273/.0000/.1356; 80:.9023/.0000/.1780; 85:.8708/.0000/.2288; 90:.8374/.0000/.2797 |
| Held-out kh-kh | 30:1.0000/.0000/.0000; 50:1.0000/.0000/.0000; 70:.9940/.0000/.0119; 80:.9940/.0000/.0119; 85:.9940/.0000/.0119; 90:.9940/.0000/.0119 |
| Held-out la-la | 30:1.0000/.0000/.0000; 50:1.0000/.0000/.0000; 70:.9935/.0000/.0128; 80:.9935/.0000/.0128; 85:.9935/.0000/.0128; 90:.9935/.0000/.0128 |
| Held-out kh-la | 30:.9688/.0446/.0236; 50:.9683/.0268/.0394; 70:.9597/.0179/.0630; 80:.9426/.0179/.0945; 85:.9289/.0089/.1260; 90:.9191/.0000/.1496 |
| Fictional kh-kh | 30:.7812/.5909/.0385; 50:.7937/.5455/.0385; 70:.8065/.5000/.0385; 80:.8197/.4545/.0385; 85:.8197/.4545/.0385; 90:.8333/.4091/.0385 |
| Fictional la-la | 30:.7419/.5909/.1154; 50:.7541/.5455/.1154; 70:.7667/.5000/.1154; 80:.7797/.4545/.1154; 85:.7797/.4545/.1154; 90:.7797/.4545/.1154 |
| Fictional kh-la | 30:.7042/.9091/.0385; 50:.7246/.8182/.0385; 70:.7273/.7273/.0769; 80:.7097/.6364/.1538; 85:.6667/.5455/.2692; 90:.5660/.5455/.4231 |

The original corrective QA report identifies the superseded repository-local
fallback run as commit `5275260f60e097b39b3647706c2078193885ec25`; its Python
environment lacked ML dependencies and must not be treated as model
performance. An older retained local artifact records
`1f086094d3bf3d9edc704a8a9c0b5cc7e3405908`; that artifact is also superseded
and is not the corrective run. The external Phase 04 run at
`c9a237cd74d9b6eae9f3ab349089a49bf90d6059` is authoritative. Evaluation
completion does not establish acceptable model performance.

All 72 aggregate and script-specific metric records in the external validation
and evaluation JSON were programmatically recomputed from TP/FP/TN/FN and
matched, including accuracy, precision, recall, F1, FPR, FNR and unavailable
rates. This was a verification step only; no full QA execution was repeated.
