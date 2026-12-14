# ADR-001 — Main API Architecture

**Project:** Khmer Intelligent Identity Resolution Platform (K-ID)  
**Task:** T290 — Confirm API architecture  
**Date:** 2026-12-03  
**Status:** Accepted (team agreement reported by project manager; implementation pending)  
**Decision owner:** SOKHOM PANHA

## 1. Context and scope

K-ID is a 10-week academic MVP for identity resolution and Khmer/Latin name matching. The team needs a single integration path before finalizing the API contract (T291). Similarity scores are review signals, not proof of identity. Use fictional or authorized data only; identity decisions require human review and records must not be automatically merged.

## 2. Existing implementation inventory

Static inspection of the supplied `khmer-name-matching.zip` on 2026-12-03:

| Repository path | Observed implementation |
|---|---|
| `web/src/main.tsx` | React application bootstrap via `createRoot`. |
| `web/src/pages/matching/NameComparisonPage.tsx` | Local `compareNames` implementation; comparison handler updates state from local results. |
| `web/vite.config.ts` | Development `/api` proxy targets `http://127.0.0.1:8000` (Python). |
| `backend/src/main.ts` | NestJS bootstrap, Swagger setup, `PORT` or 3000. |
| `backend/src/app.controller.ts` | Root GET greeting endpoint; no name-comparison controller in the inspected backend source. |
| `matching-algorithm/api_server.py` | FastAPI application; default host 127.0.0.1 and port 8000; GET `/api/health`, POST `/api/compare`, POST `/api/romanize`, POST `/api/duplicates/check`. |
| `matching-algorithm/schemas.py` | Pydantic request and response models; `firstName`, `secondName`, nullable similarity score and explanatory fields. |

The frontend prototype and FastAPI response are not equivalent contracts. The current proxy does not implement the selected architecture. No runtime tests were executed for this ADR.

## 3. Options considered

| Criterion | A — NestJS main API (selected) | B — Direct React to FastAPI (rejected for MVP) |
|---|---|---|
| Scope | One application API for identity workflows and matching | Quick access to matching, but identity workflows need separate routing or additional Python responsibilities |
| Security | Central place to enforce application authorization and audit policy; internal service can be restricted | Requires separate exposure and coordination of access controls if both APIs are browser-facing |
| Setup | Requires NestJS forwarding, proxy change and service configuration | Existing Vite proxy already targets Python; simpler for the isolated matching demo |
| Ownership | NestJS owns application data; Python owns matching | More client-side orchestration and less clear application API boundary |
| Trade-off | Extra network hop and dependency failure handling | Lower initial integration effort but higher coordination burden for the full MVP |

Option B remains useful for isolated development tests, not the approved application request path.

## 4. Accepted decision

React communicates with NestJS for application API requests. NestJS exclusively manages PostgreSQL and calls FastAPI internally for Khmer NLP, normalization, similarity scoring and duplicate-candidate evidence. Keep the public NestJS route versioned; the standalone FastAPI service exposes `POST /api/compare`, `POST /api/romanize`, and `POST /api/duplicates/check`. Final public payload, error and compatibility rules belong to T291.

```mermaid
flowchart LR
    R[React frontend] -->|REST API| N[NestJS main API]
    N -->|Internal HTTP| P[Python FastAPI matching engine]
    P -->|Score and explanation| N
    N -->|Application data access| D[(PostgreSQL)]
    N -->|API response| R
```

**Comparison flow:** React submits two names to NestJS; NestJS validates the request and applies applicable access controls; NestJS calls FastAPI; FastAPI returns the matching result; NestJS returns the agreed response to React. A standalone comparison need not query PostgreSQL. Record-based workflows retrieve application data through NestJS only.

## 5. Service ownership

| Owner | Responsibility |
|---|---|
| SOKHOM PANHA | Architecture, project coordination, security requirements and ADR/API agreement |
| PRAVE VINUTH | React UI, API adapter, frontend proxy and result presentation |
| SOTH PICHPANHA | NestJS public API, internal Python client, PostgreSQL and application data access |
| THOU LAIHENG | FastAPI, Khmer NLP, matching logic and internal response behavior |
| YI MONIROM | Authorized/fictional dataset, integration QA and matching evaluation |

## 6. Consequences and implementation follow-up

- T291: agree the versioned request/response contract, validation, error mapping and compatibility with the existing UI; do not invent unavailable matching signals.
- T294: prepare the frontend adapter and point the development API proxy at NestJS (default port 3000).
- T295: prepare the NestJS integration path, configurable Python service URL, timeouts and failure handling.
- T21/T293: database sketch/design remains under the NestJS/PostgreSQL owner.
- Security: restrict Python and PostgreSQL exposure, enforce applicable authorization at NestJS, minimize forwarded data and avoid logging raw names unnecessarily. These are target requirements, not verified implemented controls.
- Develop locally with manual setup first; introduce Docker Compose during integration. Cloud deployment follows stable local integration, subject to hosting availability and budget.
- Prioritize a working, secure MVP, matching quality and maintainable engineering within the deadline. Use professional documentation with clear explanations and diagrams.
- T7: link this ADR and the agreed T291 contract in the dated scope/API agreement; assign unresolved decisions.

## 7. Approval and closure

The project manager confirmed that all team members agreed to the architecture and that the lecturer did not mandate a specific technical architecture. This records the reported agreement; no independent signatures or meeting minutes were supplied. Attach team approval evidence if required by the course or task tracker.

| T290 acceptance criterion | Evidence |
|---|---|
| Inventory React, NestJS and Python entry points | Section 2 |
| Compare options by scope, security and setup | Section 3 |
| Obtain team agreement | Project manager confirmation, recorded above |
| Record approved request path and owners | Sections 4–5 |
| Explicitly document alternative | Section 3 |

**Closure recommendation:** Commit this ADR at `docs/architecture/ADR-001-main-api-architecture.md`, link it to T290, and mark T290 Done once the project manager verifies the recorded agreement and repository publication. Implementation and runtime testing remain separate follow-up work.
