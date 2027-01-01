# T387 — Intelligent Document Scanner Architecture

**Assigned member:** SOKHOM PANHA  
**Status:** Architecture requirement / proposed implementation  
**Document version:** 1.0  
**Date:** 2027-01-01

## Purpose and status boundary

This document turns the scanner extension in the v1 API contract and PR #57 into an implementation boundary. It is a design deliverable, not evidence that OCR or scan sessions are implemented.

The repository evidence is:

| Area | Observed status |
|---|---|
| React scanner page | Present, but upload and extracted values are local simulated state in `web/src/pages/tools/DocumentScannerPage.tsx`. |
| Public scan-session routes | Documented as `proposed` in `docs/api/openapi-v1.yaml`; no runtime implementation was verified. |
| Internal OCR route | Documented as `proposed` in `docs/api/openapi-internal-nlp.yaml`; no OCR implementation was verified. |
| Existing matching/NLP routes | Existing service and contracts are available, subject to the compatibility findings and existing role controls. |
| PostgreSQL identity persistence | NestJS-owned in the agreed architecture; scanner persistence is not implemented/verified. |

## System boundaries

```mermaid
flowchart LR
    U[Authorized Admin or Reviewer]
    R[React frontend\nCapture, upload, polling, editable preview]
    N[NestJS main backend\nAuth, RBAC, session ownership, validation, orchestration]
    S[(Temporary document storage\nEncrypted originals, previews, drafts, worker copies)]
    F[Internal FastAPI OCR and matching\nOCR extraction, comparison, candidate evidence]
    P[(PostgreSQL\nApproved identities, scan receipt/audit metadata)]
    C[Human review\nCorrect fields and decide disposition]
    X[Ranked identity recommendations\nReview evidence only]
    D[Cleanup worker/service\nRevoke access and delete temporary data]

    U --> R
    R -->|JWT + multipart / JSON| N
    N -->|owned session bytes| S
    N -->|private authenticated OCR request| F
    F -->|structured OCR result| N
    N -->|draft + issues + recommendations| R
    R --> C
    C -->|explicit edits and decisions| R
    R --> N
    N --> X
    X -->|human selects, creates, skips| C
    N -->|approved persistence only| P
    N -->|confirmation, cancellation, expiry| D
    D --> S
```

### Ownership rules

1. NestJS is the only owner of authorization, authenticated organization/session ownership, candidate scope, PostgreSQL access, approved identity creation, selection handling, audit, idempotency and cleanup orchestration.
2. FastAPI receives validated document bytes from NestJS over a private authenticated connection. It must not accept browser credentials, client storage URLs, or direct database access; it must not bypass NestJS authorization or persist identities.
3. React never calls FastAPI directly. It displays drafts and recommendations, lets an authorized human edit them, and submits explicit decisions to NestJS.
4. Temporary storage is not the system of record. Only approved identity data and necessary audit/receipt metadata may survive the approved cleanup workflow.
5. A recommendation, duplicate flag or OCR confidence is evidence for review, never an identity decision and never permission to merge or overwrite.

## Proposed lifecycle

1. React captures camera JPEG/PNG or uploads supported files.
2. NestJS validates type, signature, size/count/page limits and authenticated scope before creating a session.
3. NestJS stores encrypted temporary originals and sends each accepted document to FastAPI OCR.
4. FastAPI returns ordered page outcomes. NestJS publishes a `review` draft, including partial issues and seven-field entries.
5. NestJS obtains organization-scoped active identity candidates through the existing search/matching boundary and returns ranked recommendations. Unavailable scores remain unavailable.
6. Admin or Reviewer reviews the protected preview and editable draft. Edits increment the session version and trigger affected recommendation recalculation.
7. Admin confirmation supplies one explicit decision per current entry and an idempotency key. NestJS rechecks ownership, role, version, active target and validation, then atomically persists approved creates/selections, audit events and receipt metadata.
8. Selecting an existing identity is a reference only; it must not modify that identity. No automatic merge is allowed.
9. Confirmation, cancellation, or expiry revokes preview access and causes durable cleanup of temporary data, including abandoned worker copies.

## Proposed versus implemented behavior

The following are requirements for downstream implementation, not claims about the current repository:

- OCR, scan-session storage, protected previews, editable drafts, ranked scanner recommendations, transactional confirmation and cleanup require implementation.
- The current React page does not prove camera capture, multi-file upload, PDF processing, OCR, authorization, persistence or cleanup.
- The API contract's route and schema names are the proposed integration contract. Any change requires synchronized updates to public OpenAPI, internal NLP OpenAPI, backend/frontend DTOs and acceptance evidence.

## Open architecture decisions

The following remain pending and must not be silently chosen in implementation: numeric file/image/PDF limits; session lifetime; OCR technology/model; approved retention durations; whether Reviewer-created sessions may later be confirmed by Admin; durable cleanup retry/dead-letter policy; approved persistence fields beyond the current identity schema; and the final organization-isolation readiness decision.

