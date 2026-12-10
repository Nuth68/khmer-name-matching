# T298 — Baseline Comparison Results & Integration Verification

**Task:** T298 — Prepare integration tests and baseline dataset (linked to T299 Blocking Action B09)  
**Owner:** YI MONIROM  
**Date:** 2026-12-07  
**Baseline Reference:** `test/T34_baseline/T34_baseline_summary.json`, `test/T34_baseline/T34_baseline_report.md`, `test/T35_preliminary_evaluation.md`  
**E2E Test Cases:** `test/T298_E2E_integration_test_cases.md`

---

## 1. Current Member Completion & Readiness Status (as of 2026-12-07)

| Area | Owner (T299) | Current Repository State | T298 Impact |
|---|---|---|---|
| **Backend (`backend/`)** | SOTH PICHPANHA (B02, B03) | Only `GET /` greeting (`AppController`) exists; no `/api/v1/*` endpoints or PostgreSQL migrations applied. | E2E API/DB/RBAC cases (`E2E-INT-001`–`019`) **cannot execute yet**. |
| **Frontend (`web/`)** | PRAVE VINUTH (B04) | `web/vite.config.ts` still proxies `/api` to `http://127.0.0.1:8000` (Python) instead of NestJS. | Full `React → NestJS → FastAPI` path **not yet wired**. |
| **NLP (`matching-algorithm/`)** | THOU LAIHENG (B05, B06) | Baseline `name_similarity.py` + `api_server.py` (`POST /api/v1/names/compare`) operational; T297 Khmer–Latin improvement not yet merged. | **Baseline benchmark** is reproducible; **post-T297 comparison** pending B05. |
| **QA (`test/`)** | YI MONIROM (B08, B09) | `T33_*`, `T34_baseline/`, `T35_preliminary_evaluation.md`, and now `T298` test cases & baseline comparison prepared. | Ready to execute once B02–B06 land. |

---

## 2. Live Component Verification (2026-12-07)

| Component | Command Run | Observed Result | Scope Note |
|---|---|---|---|
| **Python NLP & FastAPI Unit Tests** | `matching-algorithm/.venv/bin/python -m unittest discover -s matching-algorithm -p "test_*.py"` | **PASS** — 14 tests in 0.120s | Covers `name_similarity.py` and FastAPI `api_server.py` standalone only. |
| **NestJS Backend Unit Tests** | `npm --prefix backend test` | **PASS** — 1 file, 1 test (`AppController` root greeting) | Does not cover `/api/v1/*` contract endpoints (not yet implemented). |
| **NestJS Backend Starter E2E** | `npm --prefix backend run test:e2e` | **PASS** — 1 file, 3 tests (`GET /`, `/api`, `/api-json`) | Starter greeting and Swagger only; `/api/v1/*` not yet implemented. |
| **FastAPI `/api/v1/names/compare` (`TestClient`)** | `POST /api/v1/names/compare` (`E2E-INT-008`–`010`) & `GET /api/health` | **PASS** — `200 OK` (`78` kh-kh, `89` la-la, `100` dict-assisted, `None` unavailable) | Standalone FastAPI only (bypassing NestJS/Postgres). |
| **Full E2E Integration Suite** | N/A | **BLOCKED** (0/19 executed) | Waiting on B02 (NestJS endpoints), B03 (Postgres migrations), B04 (React proxy/adapter). |

---

## 3. Baseline Benchmark Results (Pre-Integration / Pre-T297 Reference)

Evaluated on **741 total rows** (`data/samples/fictional_pairs.csv`: 156 rows across `khmer-khmer`, `khmer-latin`, `latin-latin`; `data/splits/test.csv`: 585 `as-is` rows), excluding **12 uncertain (`-1`) rows** (`729` evaluated rows, `448` binary-evaluated excluding `281` unavailable rows).

### 3.1 Overall Baseline Metrics by Threshold (`T34_baseline_summary.json`)

| Threshold | Binary Eval | TP | FP | TN | FN | Unavailable | Unavail Rate | Precision | Recall | F1 | Acc (excl. unavail) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **70** | 448 | 155 | 46 | 185 | 62 | 281 | 38.55% | 0.7711 | 0.7143 | 0.7416 | 0.7589 |
| **80 (default)** | 448 | 147 | 34 | 197 | 70 | 281 | 38.55% | 0.8122 | 0.6774 | 0.7387 | 0.7679 |
| **85** | 448 | 141 | 26 | 205 | 76 | 281 | 38.55% | 0.8443 | 0.6498 | 0.7344 | 0.7723 |
| **90** | 448 | 114 | 21 | 210 | 103 | 281 | 38.55% | 0.8444 | 0.5253 | 0.6477 | 0.7232 |

### 3.2 Baseline Breakdown at Default Threshold `80` (`T35_preliminary_evaluation.md`)

| Dataset / Mode | Total Rows | Excl. `-1` | Precision | Recall | F1 | Unavail Rate | Key Observation |
|---|---:|---:|---:|---:|---:|---:|---|
| Fictional `khmer-khmer` | 52 | 4 | 0.6053 | 0.8846 | 0.7188 | 0.00% | High recall, lower precision on similar non-matches. |
| Fictional `khmer-latin` | 52 | 4 | 0.7500 | 1.0000 | 0.8571 | 87.50% | Only 6 binary-evaluated rows; 3-entry dictionary bottleneck. |
| Fictional `latin-latin` | 52 | 4 | 0.5610 | 0.8846 | 0.6866 | 0.00% | Same-script character similarity causes false positives. |
| Splits `test.csv` (`as-is`) | 585 | 0 | 1.0000 | 0.6049 | 0.7538 | 40.85% | Zero FP on this split, but 239 unavailable rows. |

---

## 4. Baseline Comparison Matrix (Baseline vs. Post-T297 & Integrated E2E)

> Fill the **Integrated / Post-T297** columns after B02–B06 are merged and `matching-algorithm/run_baseline_eval.py` + `test/T298_E2E_integration_test_cases.md` are executed.

| Metric / Gate | Baseline (T34/T35) | Hybrid XGBoost (T366) | Delta | Acceptance Target |
|---|---:|---:|---:|---|
| **Overall F1 @ T=80 (729 rows)** | 0.7387 | **0.9163** | **+0.1776** | Improve without inflating FP |
| **Overall Unavailable Rate** | 38.55% (281/729) | **0.00% (0/729)** | **-38.55 pp** | Reduce cross-script unavailable |
| **`splits/test.csv` F1 @ T=80 (585 rows)** | 0.7538 | **0.9735** (AUC `0.9987`) | **+0.2197** | Improve cross-script/order recall |
| **`splits/test.csv` `kh-la` Unavail Rate** | 100.00% | **0.00%** (`kh-la` F1 `0.9688` @ T=35) | **-100.00 pp** | Eliminate cross-script unavailability |
| **`splits/test.csv` `order_or_format` Recall** | 44.0% | **100.0%** (109/109 @ T=35) | **+56.0 pp** | Resolve swapped order & spacing |
| **`splits/test.csv` `hard_negative` Accuracy** | N/A | **97.62%** @ T=35 (`1` FP total @ T=80) | — | Suppress hard-negative FPs |
| **Fictional `khmer-latin` Unavail Rate** | 87.50% | **0.00%** (`kh-la` F1 `0.7246` @ T=35) | **-87.50 pp** | Significant reduction via T297/T366 |
| **E2E Integration Pass Rate (`E2E-INT-001`–`019`)** | 0 / 19 (Blocked) | _Pending B02–B04_ | _TBD_ | 19 / 19 P0 gates passing |
| **Unavailable NLP Graceful Handling (`E2E-INT-012`–`014`)** | N/A (Direct Python only) | _Pending B02_ | _TBD_ | `503` / `PENDING`, zero fabricated scores |

---

## 5. Caveats & Rules for Comparison

1. **Synthetic / benchmark data only:** Do not extrapolate T34/T35 metrics to live Cambodian production records.
2. **Null means unavailable:** Cross-script pairs without coverage must return `score: null` (`method: "unavailable"`), never `0`.
3. **Human-in-the-loop:** Scores are similarity signals only; no automatic identity merging.
