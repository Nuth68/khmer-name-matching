# T387 — Scanner Requirements and Traceability

**Assigned member:** SOKHOM PANHA  
**Status:** Requirements baseline / proposed feature  
**Document version:** 1.0  
**Date:** 2027-01-01

## Scope

The scanner transcribes identity entries from authorized documents, presents editable evidence, ranks possible active identities, and requires an explicit human disposition for every entry. It does not merge records automatically and does not establish identity from OCR or similarity alone.

### Document types and input methods

| Requirement | Priority | Acceptance condition |
|---|---:|---|
| Student name lists | P0 | A supported test document can produce a review draft with page/entry provenance or a sanitized page issue. |
| Attendance sheets | P0 | Same as above; row-level unreadable values remain null. |
| Registration forms | P0 | Same as above; form fields are editable before confirmation. |
| Cambodian national IDs | P0 | Same as above; document number remains text and is never mapped to KID reference. |
| Passports | P0 | Same as above; nationality is nullable and never inferred when unreadable. |
| Student IDs | P0 | Same as above; protected preview and review flow apply. |
| Camera capture | P0 | Camera capture produces validated JPEG or PNG bytes sent to NestJS. |
| JPG/JPEG and PNG | P0 | Extension, declared MIME type, signature and bounded decode are checked. |
| Multiple images | P0 | Ordered files/pages are preserved in one session and all accepted documents are represented. |
| Single-page PDF | P0 | Valid PDF is decoded and page 1 is represented. |
| Multi-page PDF | P0 | All pages receive ordered outcomes or sanitized failures; partial documents remain reviewable. |
| Printed Khmer recognition | P0 | Printed Khmer is processed on every page by the OCR boundary. |
| Printed Latin recognition | P0 | Printed Latin is processed on every page by the OCR boundary. |
| Handwriting recognition | P2 | Optional capability; absence must produce null/issue, never fabricated values. |

Reject malformed files, MIME/signature mismatches, encrypted PDFs and configured limit violations before work is accepted. The actual numeric limits are pending approval.

## Extracted fields

Every draft entry contains these seven keys. Each value is nullable:

`khmerName`, `latinName`, `dateOfBirth`, `gender`, `documentNumber`, `address`, `nationality`.

Missing, ambiguous or unreadable values are `null`. The service must never infer a script, gender, nationality, address or identity value. Document numbers are strings, including leading zeroes and formatting that is intentionally preserved. Dates must be represented as unambiguous calendar dates when readable. OCR confidence is field-level evidence, not identity confidence; it is omitted when unavailable and cleared after human correction.

The current identity schema/API does not approve every scanner field for persistence. In particular, document number, address and nationality are review-only until schema, permissions and retention are approved. They must not be mapped to the generated KID reference or to `province`.

## Human review and matching

- The preview, page issues, editable fields, duplicate peers and ranked recommendations are shown together.
- Admin and Reviewer may review scanner drafts, subject to session ownership and organization scope. Viewer is denied scanner access.
- A recommendation can be selected, rejected, or ignored only by an explicit human decision.
- Selecting an existing identity references it and does not overwrite or update it.
- Creating a new identity reuses the existing authorized identity-create validation and permissions; no scanner-specific path may create an identity for an unauthorized role.
- Confirmation must include one decision for every current entry, use optimistic version checking, and be atomic across approved identity writes, audit events and the minimal receipt.
- No automatic merge, no automatic identity confirmation, and no silent overwrite are permitted.
- Similarity scores, duplicate flags and OCR confidence must preserve unavailable/null as distinct from zero.

## API alignment

The proposed public workflow is documented in `docs/api/API-CONTRACT-v1.md` and `docs/api/openapi-v1.yaml`: create, read, edit, preview, confirm and cancel scan sessions. The proposed private OCR operation is `POST /api/ocr/extract` in `docs/api/openapi-internal-nlp.yaml`. Those files label scanner routes as proposed; they are not runtime evidence.

## Traceability matrix

Task descriptions for T388–T399, ownership and implementation evidence were not present in the repository. The task column below is therefore an explicit tracker verification dependency, not an invented assignment.

| ID | Requirement | Priority | Responsible component | Team member (verified) | Downstream task | Acceptance criteria | Required evidence | Status | Version |
|---|---|---:|---|---|---|---|---|---|---|
| SCN-01 | Support six document types and supported image/PDF inputs | P0 | React/NestJS validation + OCR | Unverified | T388–T399: exact task to verify | Test matrix covers each type/input and rejects invalid structure | Automated/API cases with fixture IDs and logs | Proposed | 1.0 |
| SCN-02 | Recognize printed Khmer and Latin; handwriting is optional P2 | P0/P2 | FastAPI OCR | Unverified | T388–T399: exact task to verify | Khmer/Latin fixtures return fields or null/issues; handwriting never fabricates | OCR response captures and model/config record | Proposed | 1.0 |
| SCN-03 | Return seven nullable fields and preserve document numbers as text | P0 | FastAPI + NestJS DTO | Unverified | T388–T399: exact task to verify | All keys exist; unreadable values are null; leading zeroes survive | Contract tests and JSON fixtures | Proposed | 1.0 |
| SCN-04 | Keep frontend → NestJS → FastAPI boundaries | P0 | NestJS orchestration | SOKHOM PANHA (architecture/scope, verified in contract) | T388–T399: exact task to verify | React cannot call FastAPI; FastAPI has no identity DB write path | Network trace, service auth test, code review | Proposed | 1.0 |
| SCN-05 | Protect session ownership and organization scope | P0 | NestJS auth/RBAC | SOTH PICHPANHA (auth/persistence owner in contract; scanner task unverified) | T388–T399: exact task to verify | Cross-user/org reads, previews, edits and confirmations return 403/404 | Role/scope integration tests and audit evidence | Proposed | 1.0 |
| SCN-06 | Provide editable preview and recompute affected evidence | P0 | React + NestJS | PRAVE VINUTH (frontend owner in contract; scanner task unverified) | T388–T399: exact task to verify | Correction is visible, version advances, affected flags/recommendations refresh | Browser/API recording and response snapshots | Proposed | 1.0 |
| SCN-07 | Require explicit human disposition; no auto-merge/overwrite | P0 | NestJS confirmation | SOTH PICHPANHA (persistence owner in contract; scanner task unverified) | T388–T399: exact task to verify | Unresolved/multiple decisions rejected; selection leaves target unchanged | Transaction test, audit event and before/after identity snapshots | Proposed | 1.0 |
| SCN-08 | Persist only approved fields atomically | P0 | NestJS/PostgreSQL | SOTH PICHPANHA (database owner in contract; scanner task unverified) | T388–T399: exact task to verify | Successful batch commits all approved writes; failure rolls back | DB transaction log and receipt reconciliation | Proposed | 1.0 |
| SCN-09 | Clean temporary data on confirmation, cancellation and expiry | P0 | NestJS cleanup service/storage | Unverified | T388–T399: exact task to verify | Originals, drafts, previews and worker copies inaccessible/deleted for all triggers | Storage inventory before/after, retry/dead-job evidence | Proposed | 1.0 |
| SCN-10 | Rank active identity recommendations as review evidence | P0 | NestJS + existing FastAPI matching | THOU LAIHENG (NLP/threshold owner in contract; scanner task unverified) | T388–T399: exact task to verify | Scoped active candidates ranked deterministically; null score not zero | Matching fixtures, outage/null tests, response snapshots | Proposed | 1.0 |
| SCN-11 | Validate privacy, redaction and retention approval | P0 | Security/QA | SOKHOM PANHA (security/scope owner in contract) | T388–T399: exact task to verify | Logs/errors exclude bytes, OCR text, field values and secrets; retention decision recorded | Security review, log inspection, approval record | Proposed | 1.0 |
| SCN-12 | Verify implementation against the approved contract | P0 | QA/integration | YI MONIROM (full-stack/dataset owner in contract; formal QA owner noted) | T388–T399: exact task to verify | Public/internal schemas, runtime routes and acceptance evidence agree | QA report and generated route comparison | Proposed | 1.0 |

## Requirements not yet verified

No repository evidence verifies OCR quality, scan-session endpoints, protected preview access, cleanup execution, transactional confirmation, retention approval, production organization isolation, or T388–T399 decomposition/ownership. These are blockers for claiming implementation readiness.

