# T387 — Scanner Acceptance Checklist

**Document version:** 1.0  
**Date:** 2027-01-01  
**Current disposition:** Documentation ready for review; implementation acceptance not claimed

## Acceptance checklist

| Check | Required result | Evidence expected | Current status |
|---|---|---|---|
| Six document types | Student lists, attendance sheets, registration forms, Cambodian national IDs, passports and student IDs are in the test matrix | Fixture matrix and results | Documented; not executed |
| Input methods | Camera JPEG/PNG, JPG/JPEG, PNG, multiple images, single-page PDF and multi-page PDF are covered | Upload/API test report | Documented; not executed |
| Script priorities | Printed Khmer and Latin are P0; handwriting is P2 | OCR capability report | Documented; not executed |
| Seven fields | All seven nullable keys are present; unreadable values are null | Contract fixtures | Documented; not executed |
| Text preservation | Document numbers remain text, including leading zeroes | JSON and persistence assertions | Documented; not executed |
| No fabrication | No inferred values, scores or identity decisions | Negative/ambiguous OCR and outage tests | Documented; not executed |
| Architecture boundary | React → NestJS → FastAPI; NestJS owns auth/session/DB/persistence; FastAPI cannot persist identities | Network trace and code review | Documented; not verified |
| Editable review | Authorized reviewer can correct draft; version increments and evidence refreshes | UI/API recording | Proposed; not implemented |
| Recommendations | Active, scoped candidates rank deterministically; null score is not zero | Matching snapshots and outage test | Proposed; not implemented |
| Human decision | Every entry gets an explicit select/create/skip decision; no auto-merge | Confirmation validation and audit | Proposed; not implemented |
| Existing identity safety | Selection does not modify the target identity | Before/after DB assertions | Proposed; not implemented |
| Role enforcement | Admin/Reviewer review; Viewer is denied; existing create guards preserved | RBAC tests for all backend roles | Proposed; not implemented |
| Cleanup: confirmation | Original, draft, preview, thumbnail and worker copies become inaccessible and are cleaned | Storage/DB inventory and retry evidence | Proposed; not implemented |
| Cleanup: cancellation | Same cleanup behavior, including in-progress work fencing | Cancellation race test | Proposed; not implemented |
| Cleanup: expiry | Same cleanup behavior for abandoned sessions/jobs | Expiry/worker reconciliation test | Proposed; not implemented |
| Privacy | Logs/errors omit raw documents, OCR text, field values, credentials and upstream diagnostics | Redacted logs and security review | Documented; not verified |
| Retention | Approved retention/backup/deletion decision exists before production | Signed policy decision | Pending |
| Traceability | T388–T399 descriptions, owners and exact dependencies are confirmed in tracker | Tracker export or linked task records | Pending |

## Manual verification sequence

1. Use synthetic fixtures for all six document types and every input method; include printed Khmer, printed Latin, mixed/ambiguous text, unreadable fields, leading-zero document numbers and multi-page documents.
2. Exercise Admin, Reviewer, Viewer and SUPERADMIN with backend-issued credentials. Verify frontend visibility and direct API denial independently; do not rely on UI hiding.
3. Trace the browser network: React must call only NestJS, and NestJS must use a private service credential for FastAPI.
4. Edit an OCR draft, refresh it, submit stale and duplicate confirmation requests, and verify version conflicts, idempotent replay and atomic rollback.
5. Select an existing identity and compare its complete database row before and after confirmation. Verify no overwrite or merge.
6. Cancel during processing, confirm a review session, and allow a session to expire. Inspect storage, queues, temporary tables, preview access and cleanup retry records after each path.
7. Inspect logs and audit events for redaction, actor/resource/request correlation and absence of raw values.
8. Obtain explicit decisions for retention durations, backup handling, SUPERADMIN scanner access, Reviewer-created session confirmation, configured limits and T388–T399 ownership before implementation sign-off.

## Review blockers

- OCR and scan-session runtime implementation is absent/unverified.
- The current React page is a local-state simulation.
- Numeric limits, retention durations and some role semantics require approval.
- T388–T399 task descriptions and owners were not found locally.
- Existing QA evidence explicitly places document scanning/OCR in later scope; it cannot be reused as scanner acceptance evidence.

## Suggested handoff

T387 documentation is ready for architectural and product review, but not for implementation acceptance. After decisions are recorded, downstream implementers should update the public/internal contracts together with runtime code and attach the evidence listed above.

