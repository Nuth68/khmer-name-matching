# Identity Record Database Design — T293 / T305

**Project:** K-ID (Khmer Intelligent Identity Resolution Platform)  
**Target database:** PostgreSQL 15+  
**Status:** Reviewed design; `M001`–`M003` implemented as versioned migrations in `backend/migrations/` and applied locally on 2026-12-11. `M004`/`M005` remain deferred.

**Source tasks:** T21 initial sketch, T293 carry-over sketch, T305 reviewed design.  
**Related inputs:** `docs/reports/WEEK_1_REVIEW.md` (T41), `docs/security/SECURITY_REQUIREMENTS.md` (T6), `data/schema/pairwise_schema.json`, `matching-algorithm/schemas.py`, `web/src/types/identity.ts`.

## 1. Task history and scope

| Task | Work item | Schedule | Output in this document |
|---|---|---|---|
| T21 | Sketch initial database tables for future identity records | 2026-11-30 | Starting point: original table list, keys and privacy notes |
| T293 | Carry over the initial schema sketch | 2026-11-30 → 2026-12-04 | Sections 2–4: initial diagram, table notes, fictional rows |
| T305 | Finalize the initial identity-record database design | Reviewed 2026-12-04 | Sections 5–10: reviewed constraints, indexes, validation, migration sequence |

The earlier T21 draft (`identity_records`, `identity_names`, `identity_documents`, `identity_attributes`, `name_comparison_results`, `identity_match_candidates`) is retained in principle. T305 refines it by:

- adding an explicit tenant boundary (`organizations`) for PR-09;
- adding an explicit, append-only `identity_review_decisions` table so a human decision is stored separately from an algorithm score;
- deferring document numbers, phone/address attributes and merge history until policy approval, in line with PR-01 and the T6 rule against collecting national identification numbers in the initial prototype;
- removing free-form `request_metadata` from comparison storage to reduce PII/logging risk (PR-06).

## 2. T293 initial schema diagram

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ APP_USERS : employs
  ORGANIZATIONS ||--o{ IDENTITY_RECORDS : owns
  IDENTITY_RECORDS ||--o{ IDENTITY_NAMES : "has name forms"
  IDENTITY_NAMES ||--o{ NAME_COMPARISON_RESULTS : "left input"
  IDENTITY_NAMES ||--o{ NAME_COMPARISON_RESULTS : "right input"
  IDENTITY_RECORDS ||--o{ IDENTITY_MATCH_CANDIDATES : "left record"
  IDENTITY_RECORDS ||--o{ IDENTITY_MATCH_CANDIDATES : "right record"
  NAME_COMPARISON_RESULTS ||--o{ IDENTITY_MATCH_CANDIDATES : "supports"
  IDENTITY_MATCH_CANDIDATES ||--o{ IDENTITY_REVIEW_DECISIONS : "has decisions"

  ORGANIZATIONS {
    uuid id PK
    text code UK
    text display_name
    timestamptz created_at
  }
  APP_USERS {
    uuid id PK
    uuid organization_id FK
    text display_name
    text role
    boolean is_active
  }
  IDENTITY_RECORDS {
    uuid id PK
    uuid organization_id FK
    text external_ref UK
    text status
    date date_of_birth
    text gender
    timestamptz created_at
  }
  IDENTITY_NAMES {
    uuid id PK
    uuid identity_record_id FK
    text script
    text name_type
    text full_name
    text normalized_full_name
    text phonetic_key
    boolean is_primary
  }
  NAME_COMPARISON_RESULTS {
    uuid id PK
    uuid left_identity_name_id FK
    uuid right_identity_name_id FK
    text method
    smallint score
    text explanation
    timestamptz created_at
  }
  IDENTITY_MATCH_CANDIDATES {
    uuid id PK
    uuid organization_id FK
    uuid left_record_id FK
    uuid right_record_id FK
    uuid comparison_result_id FK
    text match_status
    numeric overall_score
  }
  IDENTITY_REVIEW_DECISIONS {
    uuid id PK
    uuid organization_id FK
    uuid candidate_id FK
    uuid reviewer_id FK
    text decision
    text reason
    timestamptz decided_at
  }
```

Deferred from the baseline diagram (not applied in M001–M003):

- `identity_documents` — document type/hash only if authorized; **no national ID number or raw scan** in the initial prototype.
- `identity_attributes` — phone, email, address and province are sensitive/changeable and stay outside the minimal record.
- `identity_merge_events` — must exist before any merge feature is built (PR-10: preserve original records and merge history).

## 3. T293 table notes

| Table | Role | Minimum required data |
|---|---|---|
| `organizations` | Tenant boundary for PR-09 record isolation | `code`, `display_name` |
| `app_users` | Minimal actor table for created/updated/reviewed-by FKs | `organization_id`, `display_name`, `role` |
| `identity_records` | Canonical record core | `organization_id`, `status`; identifiers and demographics are optional |
| `identity_names` | Khmer, Latin, mixed, alias and transliterated forms | `identity_record_id`, `script`, `full_name`, `normalized_full_name`, `is_primary` |
| `name_comparison_results` | Explainable algorithm evidence | input names, normalized names, `method`, `score`, `explanation` |
| `identity_match_candidates` | Duplicate/merge review queue, never an auto-merge | left/right records, optional comparison result, `match_status` |
| `identity_review_decisions` | Append-only human decision history | `candidate_id`, `reviewer_id`, `decision`, `reason`, `decided_at` |

**How a record and review decision are stored (done criterion):** a person/entity is one `identity_records` row in an organization plus one or more `identity_names` rows. A comparison result is evidence in `name_comparison_results`. A possible duplicate is an `identity_match_candidates` row. A human reviewer writes one or more `identity_review_decisions` rows; the latest decision is mirrored to `identity_match_candidates.match_status` by the application in the same transaction.

## 4. T293 fictional example rows

All values below are fictional/demo data. No real student, patient or national identity data is represented.

### 4.1 Organizations and actors

| `id` | `code` | `display_name` |
|---|---|---|
| `org-demo-01` | `DEMO-SCH` | Demo School |
| `org-demo-02` | `DEMO-CLINIC` | Demo Clinic |

| `id` | `organization_id` | `display_name` | `role` |
|---|---|---|---|
| `usr-demo-01` | `org-demo-01` | Demo Operator | `operator` |
| `usr-demo-02` | `org-demo-01` | Demo Reviewer | `reviewer` |

### 4.2 Records and names

| `id` | `organization_id` | `external_ref` | `status` | `date_of_birth` | `gender` |
|---|---|---|---|---|---|
| `rec-1001` | `org-demo-01` | `STU-0001` | `active` | `2003-05-15` | `female` |
| `rec-1002` | `org-demo-01` | `STU-0002` | `review` | `2004-01-12` | `female` |

| `id` | `identity_record_id` | `script` | `name_type` | `full_name` | `normalized_full_name` | `phonetic_key` | `is_primary` |
|---|---|---|---|---|---|---|---|
| `name-2001` | `rec-1001` | `khmer` | `primary` | `សុខ ដារ៉ា` | `សុខ ដារ៉ា` | `NULL` | `true` |
| `name-2002` | `rec-1001` | `latin` | `transliteration` | `Sok Dara` | `sok dara` | `NULL` | `false` |
| `name-2003` | `rec-1002` | `khmer` | `primary` | `សុខ ដារ៉ា` | `សុខ ដារ៉ា` | `NULL` | `true` |
| `name-2004` | `rec-1002` | `latin` | `transliteration` | `Sokh Dara` | `sokh dara` | `NULL` | `false` |

### 4.3 Comparison, candidate and review decision

| `id` | left name | right name | `method` | `score` | `explanation` |
|---|---|---|---|---:|---|
| `cmp-3001` | `name-2001` | `name-2004` | `dictionary-assisted` | `93` | Khmer សុខ matched Latin variant Sokh; spelling variant only. |

| `id` | `organization_id` | left record | right record | `comparison_result_id` | `match_status` | `overall_score` |
|---|---|---|---|---|---|---:|
| `cand-4001` | `org-demo-01` | `rec-1001` | `rec-1002` | `cmp-3001` | `review` | `93.00` |

| `id` | `candidate_id` | `reviewer_id` | `decision` | `reason` | `decided_at` |
|---|---|---|---|---|---|
| `dec-5001` | `cand-4001` | `usr-demo-02` | `rejected` | Names are similar but dates of birth conflict: 2003-05-15 vs 2004-01-12. No merge. | `2026-12-04T10:30:00Z` |

This example demonstrates the PR-10 rule: a high name score does **not** prove identity and must not trigger an automatic merge.

## 5. T305 reviewed design decisions

1. **Minimal core first.** `identity_records` stores only tenant, external reference, status and optional demographics. Names, evidence and contact details live in related tables or are deferred.
2. **Organization isolation is structural.** Candidate and decision tables carry `organization_id`; composite FKs prevent linking records from different organizations.
3. **Human review is explicit.** Algorithm output (`name_comparison_results.score`) and human outcome (`identity_review_decisions.decision`) are separate tables.
4. **Append-only decisions.** Do not update or delete a decision row to change an outcome; insert a new decision and update the candidate status in the same transaction.
5. **No automatic merge.** `match_status = 'accepted'` means a reviewer confirmed a match, not that records were merged. Merge history is a later migration.
6. **Ad-hoc name comparisons are not persisted.** Only comparisons explicitly attached to a review candidate are written to `name_comparison_results`; the live `POST /api/v1/names/compare` request/response remains non-persistent by default.
7. **Storage follows T6.** No national identification number, medical data, biometric data, raw document scan, free-form request metadata or unnecessary contact field in the baseline.

## 6. T305 keys, constraints and validation rules

### 6.1 `identity_records`

| Rule | Enforcement |
|---|---|
| PK | `id uuid` |
| FK | `organization_id → organizations(id)` (`RESTRICT`); `created_by`/`updated_by → app_users(id)` (`SET NULL`, optional) |
| Uniqueness | `(organization_id, external_ref)`; nullable `external_ref` allowed |
| Required | `organization_id`, `status` |
| `status` | `active`, `review`, `merged`, `inactive` |
| `external_ref` | Optional; 1–64 chars; `^[A-Za-z0-9._:-]+$`; unique per organization |
| `date_of_birth` | Optional, restricted; not in the future and within 120 years |
| `gender` | Optional, restricted; normalized to `male`, `female`, `other`, `unknown` |

### 6.2 `identity_names`

| Rule | Enforcement |
|---|---|
| PK | `id uuid` |
| FK | `identity_record_id → identity_records(id)` (`CASCADE`) |
| Required | `identity_record_id`, `full_name`, `normalized_full_name`, `script` |
| Name length | 1–150 Unicode code points after trimming (`char_length`), matching T6 IV-04 |
| Character rules | Reject leading/trailing whitespace and control characters; preserve Khmer combining marks |
| Normalization | Application writes NFC + trim/collapse whitespace + casefold result to `normalized_full_name` |
| `script` | `khmer`, `latin`, `mixed`, `unknown` |
| `name_type` | `primary`, `alias`, `maiden`, `historical`, `transliteration`, `other` |
| Primary rule | `(name_type = 'primary') = is_primary`; only one `is_primary` row per record |
| Optional | `given_name`, `family_name`, `phonetic_key`, `romanization_source`, `language_hint`, `valid_from`, `valid_to` |
| Validity window | `valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from` |

### 6.3 `name_comparison_results`

| Rule | Enforcement |
|---|---|
| PK | `id uuid` |
| FK | left/right name IDs `→ identity_names(id)` (`SET NULL` if name deleted) |
| Required | raw and normalized inputs, `script_pair`, `method`, `explanation` |
| `method` | Only currently implemented values: `levenshtein`, `dictionary-assisted`, `unavailable` |
| Score rule | `unavailable` ⇒ `score IS NULL`; other methods ⇒ `score IS NOT NULL` and 0–100 |
| `edit_distance` / `compared_length` | Optional; non-negative integers |
| `variant_type` | Optional; `mock-reference`, `spelling-candidate`, `spacing-candidate`, `name-order-candidate` |
| `dictionary_entry` | Optional JSON object snapshot only; no personal data |
| Explanation | 1–2000 chars; may contain submitted names, therefore restricted |
| `api_version` / `trace_id` | Optional internal metadata, no PII; max 20 / 64 chars |

### 6.4 `identity_match_candidates`

| Rule | Enforcement |
|---|---|
| PK | `id uuid` |
| FK | `organization_id → organizations(id)`; composite `(organization_id, left/right_record_id) → identity_records(organization_id, id)` (`CASCADE`); optional `comparison_result_id → name_comparison_results(id)` (`SET NULL`) |
| Distinct records | `left_record_id <> right_record_id` |
| Status | `pending`, `review`, `accepted`, `rejected`, `merged` |
| Uniqueness | One open candidate per unordered record pair per organization (`LEAST`, `GREATEST`) while status is `pending`/`review` |
| `overall_score` | Optional numeric 0–100 with two decimals |
| `score_breakdown` | Optional JSON object; may contain DOB/document signals, therefore restricted |

### 6.5 `identity_review_decisions`

| Rule | Enforcement |
|---|---|
| PK | `id uuid` |
| FK | composite `(organization_id, candidate_id) → identity_match_candidates(organization_id, id)` (`CASCADE`); composite `(organization_id, reviewer_id) → app_users(organization_id, id)` (`RESTRICT`) |
| Required | `reviewer_id`, `decision`, `reason`, `decided_at` |
| `decision` | `accepted` (same identity), `rejected` (not same), `needs_info` (defer) |
| `reason` | 1–1000 chars; may contain names/DOB, therefore restricted |
| Optional | `evidence_reference` (secure object-store key/hash only, never raw scan), max 512 chars |
| Immutability | No `updated_at`; insert a new row to revise a decision |

## 7. T305 indexes

| Index | Table | Purpose |
|---|---|---|
| `identity_records_org_status_idx` | `identity_records` | List records for a tenant by status |
| `app_users_org_idx` | `app_users` | Resolve actors in a tenant |
| `identity_names_record_idx` | `identity_names` | Load all names for one record |
| `identity_names_record_normalized_idx` | `identity_names` | Lookup by record + normalized name |
| `identity_names_normalized_idx` | `identity_names` | Cross-record name lookup |
| `identity_names_phonetic_idx` | `identity_names` | Future phonetic lookup, only where key exists |
| `identity_names_primary_per_record_idx` | `identity_names` | Enforce one primary name per record |
| `name_comparison_results_left_idx` / `right_idx` | `name_comparison_results` | Trace comparison evidence from a name |
| `name_comparison_results_created_idx` | `name_comparison_results` | Recent evidence for review/audit |
| `name_comparison_results_method_idx` | `name_comparison_results` | Filter by method |
| `identity_match_candidates_open_pair_idx` | `identity_match_candidates` | Prevent duplicate open review queues |
| `identity_match_candidates_status_idx` | `identity_match_candidates` | Review queue by tenant/status/time |
| `identity_review_decisions_candidate_idx` | `identity_review_decisions` | Decision history for one candidate |
| `identity_review_decisions_org_decision_idx` | `identity_review_decisions` | Reviewer analytics by tenant/outcome |

No index is created on raw names, DOB, gender or document data to avoid unnecessary sensitive lookup paths.

## 8. T305 optional and sensitive field flags

| Field | Optional? | Classification | Note |
|---|---|---|---|
| `identity_records.external_ref` | Yes | Restricted | Organization/student/patient-style reference; unique per tenant |
| `identity_records.date_of_birth` | Yes | **Restricted / sensitive** | Needed only for disambiguation; must not be shown by default |
| `identity_records.gender` | Yes | **Restricted / sensitive** | Do not infer or require |
| `identity_names.full_name` | No | **Restricted / personal** | Real names are Personal per T6 |
| `identity_names.normalized_full_name` | No | **Restricted / personal** | Derived from name; still personal data |
| `identity_names.phonetic_key` | Yes | Restricted | Derived from name; treat as personal |
| `identity_names.given_name` / `family_name` | Yes | Restricted | Optional decomposition; avoid unless needed |
| `identity_names.valid_from` / `valid_to` | Yes | Internal | Name history window |
| `name_comparison_results.*_name_input` / `normalized_*` | No | **Restricted / personal** | Stored only for review evidence, not ad-hoc API calls |
| `name_comparison_results.explanation` | No | Restricted | May quote names; keep out of application logs |
| `name_comparison_results.dictionary_entry` | Yes | Internal | Non-personal dictionary snapshot |
| `name_comparison_results.api_version` / `trace_id` | Yes | Internal | Non-PII operational metadata |
| `identity_match_candidates.overall_score` | Yes | Internal | Name similarity, never identity certainty |
| `identity_match_candidates.score_breakdown` | Yes | **Restricted** | Can contain DOB/document comparison details |
| `identity_match_candidates.reason` | Yes | Restricted | May contain personal details |
| `identity_review_decisions.reason` | No | **Restricted** | Human note; may contain personal details |
| `identity_review_decisions.evidence_reference` | Yes | **Restricted** | Pointer/hash only; no raw scan in database |
| `app_users.display_name` | No | Internal | Staff identity, not applicant identity |

Deferred fields that would be **restricted/highly sensitive** if added later: `document_number`, document images, phone, email, physical address, province, medical information and biometric data.

## 9. T305 migration sequence

| Migration | File section | Contents | Decision |
|---|---|---|---|
| `M001_core_identity.sql` | Active DDL in `identity-records-schema.sql` | `organizations`, `app_users`, `identity_records`, `identity_names`, updated-at trigger | **Apply** |
| `M002_comparison_evidence.sql` | Active DDL in `identity-records-schema.sql` | `name_comparison_results` and indexes | **Apply** |
| `M003_review_workflow.sql` | Active DDL in `identity-records-schema.sql` | `identity_match_candidates`, `identity_review_decisions`, constraints and indexes | **Apply** |
| `M004_optional_evidence.sql` | Deferred comment in SQL file | `identity_documents` with type/hash only, no number/scan | **Defer** until data-policy approval |
| `M005_merge_history.sql` | Deferred comment in SQL file | `identity_merge_events` | **Defer** until a merge feature is designed |

Recommended release: apply **M001 → M002 → M003 in order, in one deployment window**. M004/M005 are not part of the initial persistence build.

### Implementation record (2026-12-11)

| Migration | Implemented file | Runner |
|---|---|---|
| `M001_core_identity.sql` | `backend/migrations/M001_core_identity.sql` | `npm run db:migrate` |
| `M002_comparison_evidence.sql` | `backend/migrations/M002_comparison_evidence.sql` | `npm run db:migrate` |
| `M003_review_workflow.sql` | `backend/migrations/M003_review_workflow.sql` | `npm run db:migrate` |

The SQL bodies are copied from this design without changing constraint or index
names. The runner records each version in `schema_migrations` with a SHA-256
checksum, applies files in numeric order and runs each file in its own
transaction. Setup, environment variables, fictional fixture and backup/restore
instructions are in [`postgresql-setup.md`](./postgresql-setup.md); the captured
dump/restore run is in
[`backup-restore-evidence.md`](./backup-restore-evidence.md). M004/M005 remain
deferred.

### W4-03 gap-closing acceptance (2026-12-11)

W4-03 verified the implemented schema against its acceptance criteria on a
disposable clean database. No table, constraint or index name changed. The added
harness is `backend/scripts/database-acceptance.sh` plus
`backend/scripts/verify-database.sql`, run with `npm run db:acceptance`. It
proves 8 tables, 15 foreign keys, 39 `CHECK` constraints, 6 unique constraints,
30 indexes and 3 `updated_at` triggers, rejects 29 invalid-data cases with the
expected SQLSTATE, verifies the record → candidate → decision cascades and the
reviewer `RESTRICT` rule, asserts the fictional seed counts, and queries the
schema through the NestJS `PG_POOL` provider. Captured output is in
[`w4-03-acceptance-evidence.md`](./w4-03-acceptance-evidence.md).

Audit logging and any dedicated audit-log table remain W6 work under T365. The
current database stores the review audit fields and the append-only decision
shape; a mutation-blocking trigger was not added because it would be new
behaviour outside the approved `M001`–`M003` DDL.

### Approval record

| Approver role | Name | Decision | Date |
|---|---|---|---|
| Backend owner (T21/T38) |  | ☐ Approve M001–M003 / ☐ Changes requested |  |
| Security owner (T6) |  | ☐ Approve field classification / ☐ Changes requested |  |
| Project manager |  | ☐ Approve migration sequence / ☐ Changes requested |  |

Implementation note: the SQL file uses plain PostgreSQL DDL. The applied
migrations keep that DDL verbatim and are executed by the versioned runner in
`backend/src/database/migrate.ts`; a different migration tool can replace the
runner without changing the constraints or index names.

## 10. T305 open items before implementation

1. Reconcile name length: T6 IV-04 says **150 code points**; `matching-algorithm/schemas.py` currently allows 1000. This spec uses 150; the API constant must be aligned or an explicit exception recorded.
2. Confirm the auth provider mapping for `app_users`; this table is a minimal FK stub, not a full user-management design.
3. Define retention periods and deletion/backup behavior for `name_comparison_results` and `identity_review_decisions` (PR-07).
4. Confirm encryption at rest and least-privilege database roles (PR-05/SR-11) before any real records are loaded.
5. ~~Agree the migration tool and record the approval in section 9 before building persistence.~~ Resolved for the prototype: plain versioned SQL migrations run by `backend/src/database/migrate.ts`; formal sign-off remains open.
