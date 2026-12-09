# T367 — System API Contract Validation and Handoff

## 1. Task Information

- Project: Khmer Intelligent Identity Resolution Platform (K-ID)
- Task: T367 — Complete System API Contract
- Owner: SOKHOM PANHA
- Date: 2026-12-09
- Contract version: 1.1.0-draft
- OpenAPI version: 3.0.3
- Status: Validation Passed — Team Approval Pending

## 2. Objective

Complete and validate the system API contract covering the
approved Week 4–7 functional scope, allowing frontend,
backend, and AI developers to work independently using
shared API definitions.

## 3. Deliverables

| File | Action |
|---|---|
| API-CONTRACT-v1.md | Updated |
| openapi-v1.yaml | Updated |
| openapi-internal-nlp.yaml | Added |
| T367-CHANGELOG.md | Added |
| T367-VALIDATION-REPORT.md | Added |

## 4. API Coverage

| Metric | Result |
|---|---:|
| Original T291 public operations retained | 38 |
| New public operations | 9 |
| Total public operations | 47 |
| Internal NLP operations | 2 |
| Total API operations | 49 |

The contract covers:

- Authentication and user management
- Role-based access control
- Identity record management
- Khmer and Latin name comparison
- Exact and intelligent search
- Duplicate detection
- Human review and decision history
- CSV import and export
- Data quality monitoring
- Dashboard statistics
- System settings and thresholds
- Audit logging
- Internal NLP integration
- System health monitoring

No automatic identity merging is permitted.

## 5. Structural Validation

The initial structural validation reported:

| Check | Result |
|---|---|
| YAML parsing | PASS |
| Local schema reference resolution | PASS |
| Unique operation IDs | PASS |
| Response descriptions | PASS |
| Original T291 operation retention | PASS |

All 38 original T291 operation IDs remain present.

Complete schema-level backward compatibility has not
been independently established.

## 6. Final OpenAPI Validation

Validation date: 2026-12-09

Tool: Redocly CLI

Command executed:

    npx --yes @redocly/cli lint \
      docs/api/openapi-v1.yaml \
      docs/api/openapi-internal-nlp.yaml

Configuration: Built-in recommended configuration.

### Validation Results

| Specification | Errors | Warnings | Result |
|---|---:|---:|---|
| openapi-v1.yaml | 0 | 2 | PASS |
| openapi-internal-nlp.yaml | 0 | 3 | PASS |
| Total | 0 | 5 | PASS |

Public API validation time: 64 ms.

Internal NLP API validation time: 6 ms.

CLI output:

    Woohoo! Your API descriptions are valid.
    You have 5 warnings.

The OpenAPI validation acceptance criterion is satisfied.

## 7. Security Correction

The initial validation identified two security-defined
errors in the internal NLP specification.

Both errors were resolved by adding the following
root-level declaration:

    security: []

This explicitly documents the proposed internal API
policy without application-level authentication.

The proposed architecture requires:

- React communicates only with NestJS.
- NestJS communicates with the internal FastAPI service.
- FastAPI is not publicly exposed in deployment.
- Internal service access is restricted.
- Public authentication and authorization are enforced
  by NestJS.
- PostgreSQL is accessed through NestJS.

The security declaration does not enforce network
isolation. Deployment isolation and service authentication
requirements must be confirmed by the responsible owners.

## 8. Remaining Warnings

| Rule | Count | Resolution |
|---|---:|---|
| info-license | 2 | Await approved project license |
| no-server-example.com | 2 | Retain local development URLs |
| operation-4xx-response | 1 | Confirm actual health endpoint behavior |
| Total | 5 | Non-blocking lint warnings |

No unsupported license, production URL, or error
response has been introduced to suppress warnings.

## 9. Parallel Development Readiness

| Member | Responsibility |
|---|---|
| SOKHOM PANHA | Architecture, security, contract and QA |
| PRAVE VINUTH | React frontend and API integration |
| SOTH PICHPANHA | NestJS backend, database and deployment |
| THOU LAIHENG | NLP service and AI integration |
| YI MONIROM | Full-stack features and dataset preparation |

Frontend developers can use contract-based mock responses.

Backend developers can implement endpoints using the
documented request and response schemas.

AI developers can work independently against the
internal NLP interface.

Final integration remains subject to interface approval,
implementation completion and integration testing.

## 10. Acceptance Criteria

| Acceptance Criterion | Status |
|---|---|
| Core API features documented | COMPLETE |
| Public OpenAPI specification updated | COMPLETE |
| Internal NLP specification documented | COMPLETE |
| Request and response schemas documented | COMPLETE |
| Authentication and authorization documented | COMPLETE |
| OpenAPI validation without errors | PASS |
| Independent development supported | READY |
| Target and implemented behavior distinguished | COMPLETE |
| Team approval recorded | PENDING |
| Internal NLP interface confirmation | PENDING |

## 11. Remaining Actions

- Obtain team approval for contract version 1.1.0-draft.
- Confirm internal NLP health path and response types.
- Confirm private-network and service authentication policy.
- Confirm proposed CSV limits and access permissions.
- Confirm dashboard aggregate definitions.
- Confirm system preference fields and defaults.
- Verify actual endpoints during implementation.
- Complete integration and security testing under the
  corresponding QA tasks.

All proposed operations remain target contracts until
implementation evidence becomes available.

## 12. Final Decision

- Documentation coverage: COMPLETE
- Structural validation: PASS (reported)
- OpenAPI validation: PASS
- Validation errors: 0
- Non-blocking warnings: 5
- Parallel development readiness: GO
- Final contract approval: PENDING
- Runtime verification: PENDING

T367 has completed its documentation and OpenAPI
validation requirements.

The task remains In Progress until the required team
approval and outstanding contract confirmations are
recorded.

This validation does not certify runtime functionality,
deployment readiness, or production security.