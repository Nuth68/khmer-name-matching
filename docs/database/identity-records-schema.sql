-- Identity record database design — T293 / T305
-- Target: PostgreSQL 15+
-- Status: applied as versioned migrations in backend/migrations/ (M001-M003);
--         M004/M005 remain deferred. This file remains the design reference.
--
-- Apply in order:
--   M001_core_identity.sql        (active below)
--   M002_comparison_evidence.sql  (active below)
--   M003_review_workflow.sql      (active below)
-- Deferred, do not apply without approval:
--   M004_optional_evidence.sql    (commented placeholder below)
--   M005_merge_history.sql        (commented placeholder below)
--
-- Companion notes, diagram, fictional rows and sign-off:
--   docs/database/identity-records-schema.md

-- ============================================================================
-- M001_core_identity.sql — tenant, actors and canonical record/name forms
-- ============================================================================
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Tenant boundary required by PR-09 (organization-level record isolation).
CREATE TABLE organizations (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code            text NOT NULL UNIQUE
                    CHECK (code ~ '^[A-Za-z0-9_-]{1,32}$'),
    display_name    text NOT NULL
                    CHECK (char_length(display_name) BETWEEN 1 AND 120),
    created_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE organizations IS 'Tenant boundary. Every identity record belongs to exactly one organization.';

-- Minimal actor stub for FK integrity. Replace with the real auth/user table
-- when authentication is implemented; do not store passwords here.
CREATE TABLE app_users (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    display_name    text NOT NULL
                    CHECK (char_length(display_name) BETWEEN 1 AND 120),
    role            text NOT NULL
                    CHECK (role IN ('admin', 'reviewer', 'operator', 'viewer')),
    is_active       boolean NOT NULL DEFAULT true,
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT app_users_org_id_uq UNIQUE (organization_id, id)
);

CREATE INDEX app_users_org_idx ON app_users(organization_id);

COMMENT ON TABLE app_users IS 'Minimal staff actor table; internal only, not applicant identity data.';

-- Canonical record core. Keep minimal; names, evidence and contact data are
-- separate or deferred. Demographic fields are optional and restricted.
CREATE TABLE identity_records (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    external_ref    text,
    status          text NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active', 'review', 'merged', 'inactive')),
    date_of_birth   date,
    gender          text CHECK (gender IN ('male', 'female', 'other', 'unknown')),
    created_by      uuid REFERENCES app_users(id) ON DELETE SET NULL,
    updated_by      uuid REFERENCES app_users(id) ON DELETE SET NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT identity_records_external_ref_fmt
        CHECK (external_ref IS NULL OR
               (char_length(external_ref) BETWEEN 1 AND 64 AND
                external_ref ~ '^[A-Za-z0-9._:-]+$')),
    CONSTRAINT identity_records_dob_plausible
        CHECK (date_of_birth IS NULL OR
               (date_of_birth <= CURRENT_DATE::date AND
                date_of_birth >= (CURRENT_DATE - INTERVAL '120 years')::date)),
    CONSTRAINT identity_records_org_id_uq UNIQUE (organization_id, id),
    CONSTRAINT identity_records_org_external_ref_uq UNIQUE (organization_id, external_ref)
);

CREATE INDEX identity_records_org_status_idx
    ON identity_records(organization_id, status);

COMMENT ON COLUMN identity_records.external_ref IS 'Restricted: organization/student/patient-style reference, unique per tenant.';
COMMENT ON COLUMN identity_records.date_of_birth IS 'Restricted/sensitive: optional disambiguation field only.';
COMMENT ON COLUMN identity_records.gender IS 'Restricted/sensitive: optional, never inferred or required.';
COMMENT ON COLUMN identity_records.created_by IS 'Internal actor reference; not applicant identity data.';

-- Name forms: Khmer, Latin, mixed, aliases and transliterations.
-- normalized_full_name is written by the application as NFC + trim/collapse
-- whitespace + casefold. Khmer combining marks must be preserved.
CREATE TABLE identity_names (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    identity_record_id   uuid NOT NULL REFERENCES identity_records(id) ON DELETE CASCADE,
    script               text NOT NULL
                         CHECK (script IN ('khmer', 'latin', 'mixed', 'unknown')),
    name_type            text NOT NULL DEFAULT 'primary'
                         CHECK (name_type IN ('primary', 'alias', 'maiden', 'historical',
                                              'transliteration', 'other')),
    full_name            text NOT NULL,
    given_name           text,
    family_name          text,
    normalized_full_name text NOT NULL,
    phonetic_key         text,
    romanization_source  text
                         CHECK (romanization_source IN ('dictionary', 'user_input', 'document',
                                                        'manual_review', 'unknown')),
    is_primary           boolean NOT NULL DEFAULT false,
    language_hint        text,
    valid_from           date,
    valid_to             date,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT identity_names_full_name_fmt
        CHECK (char_length(full_name) BETWEEN 1 AND 150 AND
               full_name !~ '^[[:space:]]|[[:space:]]$' AND
               full_name !~ '[[:cntrl:]]'),
    CONSTRAINT identity_names_given_name_fmt
        CHECK (given_name IS NULL OR
               (char_length(given_name) BETWEEN 1 AND 150 AND
                given_name !~ '[[:cntrl:]]')),
    CONSTRAINT identity_names_family_name_fmt
        CHECK (family_name IS NULL OR
               (char_length(family_name) BETWEEN 1 AND 150 AND
                family_name !~ '[[:cntrl:]]')),
    CONSTRAINT identity_names_normalized_fmt
        CHECK (char_length(normalized_full_name) BETWEEN 1 AND 150 AND
               normalized_full_name !~ '^[[:space:]]|[[:space:]]$'),
    CONSTRAINT identity_names_phonetic_len
        CHECK (phonetic_key IS NULL OR char_length(phonetic_key) <= 64),
    CONSTRAINT identity_names_language_hint_len
        CHECK (language_hint IS NULL OR char_length(language_hint) <= 16),
    CONSTRAINT identity_names_primary_type
        CHECK ((name_type = 'primary') = is_primary),
    CONSTRAINT identity_names_valid_window
        CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from)
);

CREATE UNIQUE INDEX identity_names_primary_per_record_idx
    ON identity_names(identity_record_id) WHERE is_primary;
CREATE INDEX identity_names_record_idx ON identity_names(identity_record_id);
CREATE INDEX identity_names_record_normalized_idx
    ON identity_names(identity_record_id, normalized_full_name);
CREATE INDEX identity_names_normalized_idx ON identity_names(normalized_full_name);
CREATE INDEX identity_names_phonetic_idx
    ON identity_names(phonetic_key) WHERE phonetic_key IS NOT NULL;

COMMENT ON COLUMN identity_names.full_name IS 'Restricted/personal: 1-150 Unicode code points; preserve Khmer marks.';
COMMENT ON COLUMN identity_names.normalized_full_name IS 'Restricted/personal: derived from full_name using the app normalization rule.';
COMMENT ON COLUMN identity_names.phonetic_key IS 'Restricted: derived from name; treat as personal data.';

-- Shared updated_at trigger for mutable tables. Decision and comparison rows
-- are append-only and intentionally have no updated_at column.
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER identity_records_set_updated_at
    BEFORE UPDATE ON identity_records
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER identity_names_set_updated_at
    BEFORE UPDATE ON identity_names
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;

-- ============================================================================
-- M002_comparison_evidence.sql — explainable algorithm output
-- ============================================================================
-- Ad-hoc name-comparison API calls are not persisted by default. Rows here
-- exist only when a comparison is explicitly retained as review evidence.
BEGIN;

CREATE TABLE name_comparison_results (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    left_identity_name_id   uuid REFERENCES identity_names(id) ON DELETE SET NULL,
    right_identity_name_id  uuid REFERENCES identity_names(id) ON DELETE SET NULL,
    left_name_input         text NOT NULL,
    right_name_input        text NOT NULL,
    normalized_left         text NOT NULL,
    normalized_right        text NOT NULL,
    script_pair             text NOT NULL
                            CHECK (script_pair IN ('khmer-khmer', 'latin-latin',
                                                   'khmer-latin', 'mixed', 'unknown')),
    method                  text NOT NULL
                            CHECK (method IN ('levenshtein', 'dictionary-assisted', 'unavailable')),
    score                   smallint
                            CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
    edit_distance           integer CHECK (edit_distance IS NULL OR edit_distance >= 0),
    compared_length         integer CHECK (compared_length IS NULL OR compared_length >= 0),
    matched_variant         text,
    variant_type            text
                            CHECK (variant_type IS NULL OR variant_type IN
                                   ('mock-reference', 'spelling-candidate',
                                    'spacing-candidate', 'name-order-candidate')),
    dictionary_entry        jsonb,
    explanation             text NOT NULL
                            CHECK (char_length(explanation) BETWEEN 1 AND 2000),
    api_version             text CHECK (api_version IS NULL OR char_length(api_version) <= 20),
    trace_id                text CHECK (trace_id IS NULL OR char_length(trace_id) <= 64),
    created_at              timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT name_comparison_results_distinct_names
        CHECK (left_identity_name_id IS NULL OR
               right_identity_name_id IS NULL OR
               left_identity_name_id <> right_identity_name_id),
    CONSTRAINT name_comparison_results_score_consistency
        CHECK ((method = 'unavailable' AND score IS NULL) OR
               (method <> 'unavailable' AND score IS NOT NULL)),
    CONSTRAINT name_comparison_results_dictionary_object
        CHECK (dictionary_entry IS NULL OR jsonb_typeof(dictionary_entry) = 'object')
);

CREATE INDEX name_comparison_results_left_idx
    ON name_comparison_results(left_identity_name_id)
    WHERE left_identity_name_id IS NOT NULL;
CREATE INDEX name_comparison_results_right_idx
    ON name_comparison_results(right_identity_name_id)
    WHERE right_identity_name_id IS NOT NULL;
CREATE INDEX name_comparison_results_created_idx
    ON name_comparison_results(created_at DESC);
CREATE INDEX name_comparison_results_method_idx
    ON name_comparison_results(method, created_at DESC);

COMMENT ON TABLE name_comparison_results IS 'Algorithm evidence only. A score is name similarity, never identity certainty.';
COMMENT ON COLUMN name_comparison_results.left_name_input IS 'Restricted/personal: submitted name retained only as review evidence.';
COMMENT ON COLUMN name_comparison_results.right_name_input IS 'Restricted/personal: submitted name retained only as review evidence.';
COMMENT ON COLUMN name_comparison_results.explanation IS 'Restricted: may quote submitted names; keep out of application logs.';
COMMENT ON COLUMN name_comparison_results.dictionary_entry IS 'Internal: non-personal romanisation dictionary snapshot.';
COMMENT ON COLUMN name_comparison_results.trace_id IS 'Internal operational ID; must not contain PII.';

COMMIT;

-- ============================================================================
-- M003_review_workflow.sql — duplicate queue and append-only human decisions
-- ============================================================================
BEGIN;

CREATE TABLE identity_match_candidates (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    left_record_id        uuid NOT NULL,
    right_record_id       uuid NOT NULL,
    comparison_result_id  uuid REFERENCES name_comparison_results(id) ON DELETE SET NULL,
    match_status          text NOT NULL DEFAULT 'pending'
                          CHECK (match_status IN ('pending', 'review', 'accepted',
                                                  'rejected', 'merged')),
    overall_score         numeric(5,2)
                          CHECK (overall_score IS NULL OR
                                 (overall_score >= 0 AND overall_score <= 100)),
    score_breakdown       jsonb,
    reason                text CHECK (reason IS NULL OR char_length(reason) BETWEEN 1 AND 1000),
    created_by            uuid REFERENCES app_users(id) ON DELETE SET NULL,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT identity_match_candidates_distinct_records
        CHECK (left_record_id <> right_record_id),
    CONSTRAINT identity_match_candidates_breakdown_object
        CHECK (score_breakdown IS NULL OR jsonb_typeof(score_breakdown) = 'object'),
    CONSTRAINT identity_match_candidates_org_id_uq UNIQUE (organization_id, id),
    CONSTRAINT identity_match_candidates_left_fk
        FOREIGN KEY (organization_id, left_record_id)
        REFERENCES identity_records(organization_id, id) ON DELETE CASCADE,
    CONSTRAINT identity_match_candidates_right_fk
        FOREIGN KEY (organization_id, right_record_id)
        REFERENCES identity_records(organization_id, id) ON DELETE CASCADE
);

-- One open review item per unordered pair per tenant. Closed pairs may be
-- reopened as a new candidate row.
CREATE UNIQUE INDEX identity_match_candidates_open_pair_idx
    ON identity_match_candidates (
        organization_id,
        LEAST(left_record_id, right_record_id),
        GREATEST(left_record_id, right_record_id)
    )
    WHERE match_status IN ('pending', 'review');

CREATE INDEX identity_match_candidates_status_idx
    ON identity_match_candidates(organization_id, match_status, created_at DESC);
CREATE INDEX identity_match_candidates_comparison_idx
    ON identity_match_candidates(comparison_result_id)
    WHERE comparison_result_id IS NOT NULL;

CREATE TRIGGER identity_match_candidates_set_updated_at
    BEFORE UPDATE ON identity_match_candidates
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE identity_match_candidates IS 'Review queue only. Never auto-merge from a name score (PR-10).';
COMMENT ON COLUMN identity_match_candidates.overall_score IS 'Internal: similarity signal, not identity certainty.';
COMMENT ON COLUMN identity_match_candidates.score_breakdown IS 'Restricted: may contain DOB/document comparison signals.';
COMMENT ON COLUMN identity_match_candidates.reason IS 'Restricted: may contain personal details.';

-- Append-only human review history. To change an outcome, insert a new row and
-- update identity_match_candidates.match_status in the same transaction.
CREATE TABLE identity_review_decisions (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id    uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    candidate_id       uuid NOT NULL,
    reviewer_id        uuid NOT NULL,
    decision           text NOT NULL
                       CHECK (decision IN ('accepted', 'rejected', 'needs_info')),
    reason             text NOT NULL
                       CHECK (char_length(reason) BETWEEN 1 AND 1000),
    evidence_reference text CHECK (evidence_reference IS NULL OR
                                   char_length(evidence_reference) <= 512),
    decided_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT identity_review_decisions_org_id_uq UNIQUE (organization_id, id),
    CONSTRAINT identity_review_decisions_candidate_fk
        FOREIGN KEY (organization_id, candidate_id)
        REFERENCES identity_match_candidates(organization_id, id) ON DELETE CASCADE,
    CONSTRAINT identity_review_decisions_reviewer_fk
        FOREIGN KEY (organization_id, reviewer_id)
        REFERENCES app_users(organization_id, id) ON DELETE RESTRICT
);

CREATE INDEX identity_review_decisions_candidate_idx
    ON identity_review_decisions(candidate_id, decided_at DESC);
CREATE INDEX identity_review_decisions_org_decision_idx
    ON identity_review_decisions(organization_id, decision, decided_at DESC);

COMMENT ON TABLE identity_review_decisions IS 'Append-only human decision history. reviewer_id is required by PR-10.';
COMMENT ON COLUMN identity_review_decisions.decision IS 'accepted=same identity, rejected=not same, needs_info=defer.';
COMMENT ON COLUMN identity_review_decisions.reason IS 'Restricted: human note, may contain names or DOB.';
COMMENT ON COLUMN identity_review_decisions.evidence_reference IS 'Restricted: secure object-store key/hash only; never a raw scan.';

COMMIT;

-- ============================================================================
-- M004_optional_evidence.sql — DEFERRED; DO NOT APPLY without policy approval
-- ============================================================================
-- Add only if a documented, authorized document workflow exists.
-- Intentionally excludes document_number and raw scans.
--
-- CREATE TABLE identity_documents (
--     id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
--     identity_record_id   uuid NOT NULL REFERENCES identity_records(id) ON DELETE CASCADE,
--     document_type        text NOT NULL,
--     document_hash        text, -- fingerprint only; no number, no image bytes
--     issuing_country      text,
--     verification_status  text NOT NULL DEFAULT 'unverified'
--                          CHECK (verification_status IN ('unverified','verified',
--                                                         'rejected','expired')),
--     source_system        text,
--     created_at           timestamptz NOT NULL DEFAULT now(),
--     updated_at           timestamptz NOT NULL DEFAULT now()
-- );

-- ============================================================================
-- M005_merge_history.sql — DEFERRED; apply before any merge feature is built
-- ============================================================================
-- PR-10 requires original records and merge history to be preserved.
--
-- CREATE TABLE identity_merge_events (
--     id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
--     organization_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
--     decision_id         uuid NOT NULL REFERENCES identity_review_decisions(id) ON DELETE RESTRICT,
--     survivor_record_id  uuid NOT NULL,
--     merged_record_id    uuid NOT NULL,
--     merged_by           uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
--     merged_at           timestamptz NOT NULL DEFAULT now(),
--     CONSTRAINT identity_merge_events_distinct CHECK (survivor_record_id <> merged_record_id)
-- );
