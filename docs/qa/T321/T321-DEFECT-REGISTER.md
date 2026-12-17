# T321 Defect Register — Corrective Review

All findings are verified against commit `c9a237cd74d9b6eae9f3ab349089a49bf90d6059`.
The original D01–D05 meanings are preserved. Additional findings begin at D06;
related findings are linked rather than double-counted. Assignments are
proposed and require PM approval.

| ID | Severity | Preserved finding / current verification | Evidence | Proposed task / owner | Status |
|---|---|---|---|---|---|
| T321-D01 | Critical | Authentication and authorization are absent; unauthorized identity access and role enforcement cannot be verified. Includes the D02 role concern from the prior consolidated draft. | Phase 05 blocked workflows; Phase 06 role/frontend evidence | T340 SOTH PICHPANHA; T341 YI MONIROM; T342 PRAVE VINUTH | Open; acceptance blocker |
| T321-D02 | Critical | NestJS adapter requests `/api/v1/names/compare`, while FastAPI exposes `/api/compare`; valid integrated comparisons fail. | Phase 05 route definitions and comparison log | T374 THOU LAIHENG; T348 SOTH PICHPANHA | Open; integration blocker |
| T321-D03 | High | CRUD, intelligent search and duplicate persistence APIs are incomplete; only identity listing was verified. | Phase 05 `blocked-workflows.csv` and identity evidence | T315 SOTH PICHPANHA; T373 SOTH PICHPANHA; T324 YI MONIROM; related scoring T319 THOU LAIHENG | Open |
| T321-D04 | High | Frontend records and duplicate interfaces are fixture-backed; browser navigation/rendering does not prove stored-record integration or review persistence. | Phase 06 data-source, search and duplicate evidence | Records integration T317/T318 PRAVE VINUTH; duplicate UI T325 PRAVE VINUTH | Open |
| T321-D05 | High | Historical NLP regression/environment finding: missing dependency issues are resolved in the external run and XGBoost loads; null-versus-zero regression remains unresolved and requires contract review. | Phase 03 retests; Phase 04 local/Docker 24/25 logs; approved API contract | T374 THOU LAIHENG; T348 SOTH PICHPANHA | Partially resolved; regression open |
| T321-D06 | High | Missing upstream route is mapped to validation/400 instead of an upstream gateway error. Related to D02, not a duplicate endpoint defect. | Phase 05 integrated comparison log | T348 SOTH PICHPANHA | Open |
| T321-D07 | High | Difficult fictional data produces high false-positive rates, especially cross-script. Similarity cannot confirm identity. | Phase 04 evaluation | T319 THOU LAIHENG | Open |
| T321-D08 | High | Cross-script transliteration/order performance is materially weaker than held-out results. | Phase 04 script-specific metrics | T374 THOU LAIHENG | Open |
| T321-D09 | Medium | Frontend TypeScript check fails with TS2322 in the CSV test fixture. | Phase 03 typecheck log | T348 SOTH PICHPANHA, with PRAVE VINUTH technical contribution | Open |
| T321-D10 | Medium | Backend development audit reports 7 vulnerabilities: 4 low, 1 moderate and 2 high, involving dependency chains including minimatch, tmp and undici. Production-only backend audit is clean. | Phase 03 audit logs | T348 SOTH PICHPANHA | Open; no forced upgrade |

The frontend full and production-only audits reported zero vulnerabilities.
Dependency audit results do not establish complete application security.

Required regression tests: authenticated role matrix, endpoint contract smoke
test, CRUD/search persistence, duplicate human-review persistence and non-merge
safeguard, null-score behavior, corrected TypeScript, targeted reverse-proxy
restart recovery, and dependency audits.
