# T313 / T311 — Working software demonstration evidence

**Project:** Khmer Intelligent Identity Resolution Platform (K-ID)
**Team:** Wait Until Tomorrow
**Date:** 2026-12-11 (ICT)
**PM / QA owner:** SOKHOM PANHA
**Tested main baseline:** `50a07e17cab4fa13aa20577cd906167edf9c7543`
**Record status:** Prepared for PM approval; no team sign-off asserted.

## Evidence provenance

Archive: `T313-QA-50a07e1.tar.gz` (513788 bytes). SHA-256: `7b3d89014e12d19c04888bc96fade1dc68c3bd1539919204bb4c9ba2e3f183db`. Retain in controlled QA storage; archive not included in this documentation package. Both environment records identify the tested commit. Archive contains 15 files (two environment records, two reports, seven screenshots, four request/response captures). Operator terminal transcripts separately support Docker startup, migration and database recovery. No independently witnessed team meeting is claimed.

## Reproduction

Use the isolated fictional-data Compose environment with loopback-only ports. Confirm `/api/v1/system/health` via the web gateway returns HTTP 200 with postgres and nlp OK. Open `http://127.0.0.1:8081`, select Intelligent Tools → Name Comparison, enter the pairs below, click Compare Names and inspect the POST request in browser network tools. Verify the visible score and explanation match the response. Do not interpret similarity as identity confirmation.

| Case | Name A | Name B | HTTP / score | Method | Evidence in `evidence-20261211-190409/` |
|---|---|---|---|---|---|
| Khmer | សុខ ដារ៉ា | សុខ តារា | 200 / 2% | hybrid-xgboost | UI-KH.json, UI-KH.png |
| Latin | Sok Dara | Sok Tara | 200 / 94% | hybrid-xgboost | UI-LATIN.json, UI-LATIN.png |
| Cross-script | សុខ ដារ៉ា | Sokh Dara | 200 / 100% | dictionary-assisted | UI-CROSS.json, UI-CROSS.png |
| Recovery | Sok Dara | Sok Tara | 200 / 94% | hybrid-xgboost | UI-recovery.json, UI-recovery.png |

All captures target the web gateway `/api/v1/names/compare`. The screenshots show the corresponding scores, explanations, methods and human-review warnings. The cross-script result shows matched romanisation. These are smoke cases, not ground-truth accuracy tests.

## Negative and recovery demonstration

- `empty.png`: empty first input disables comparison; prior result is cleared. API empty request returns 400.
- `outage.png`: controlled NLP stop produces HTTP 503 (report.json); UI displays Comparison unavailable and no similarity score. Manual screenshot review PASS.
- `UI-recovery.png`: after NLP restart, comparison returns 94% and explanation. The test does not prove every failure mode is handled.
- Invalid characters return 200/0%; 151-character input returns 413 (length enforced, contract status mismatch). Both remain defects.
- `evidence-20261211-185102/browser-blocked.png`: initial automation landed on Import & Export. Corrected external script opens Intelligent Tools first; this was a QA tooling failure, not a demonstrated product navigation defect.

## Evidence disposition

Technical T311 demonstration evidence sufficient for the tested comparison flow; PM acknowledgment pending. Full system acceptance is not granted. No real data, role-protected workflow, audit trail, or automatic database/gateway recovery demonstrated by these browser captures. A broken logo image is visible in screenshots; cause unverified, proposed low-priority follow-up.
