-- W4-03 database acceptance checks (T293/T305).
--
-- Run after migrations and the fictional fixture have been loaded into a
-- disposable database. The script proves that:
--   1. all required tables, relationships, constraints and indexes exist;
--   2. the role, review and audit fields have the expected shape;
--   3. invalid data is rejected by the database, not only by the application;
--   4. the fictional seed data has the expected counts.
--
-- All inserts and updates made here run inside one transaction and are rolled
-- back, so the fixture is not modified. Any failed assertion raises an error,
-- and `psql -v ON_ERROR_STOP=1` then exits non-zero.

BEGIN;

CREATE FUNCTION pg_temp.assert_true(ok boolean, label text) RETURNS void
LANGUAGE plpgsql AS $fn$
BEGIN
    IF ok IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'FAIL: %', label;
    END IF;
    RAISE NOTICE 'PASS  %', label;
END;
$fn$;

CREATE FUNCTION pg_temp.assert_rejects(stmt text, expected_state text, label text) RETURNS void
LANGUAGE plpgsql AS $fn$
BEGIN
    BEGIN
        EXECUTE stmt;
    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE IS DISTINCT FROM expected_state THEN
            RAISE EXCEPTION 'FAIL: % (expected SQLSTATE %, got %: %)',
                label, expected_state, SQLSTATE, SQLERRM;
        END IF;
        RAISE NOTICE 'PASS  % [SQLSTATE %]', label, SQLSTATE;
        RETURN;
    END;

    RAISE EXCEPTION 'FAIL: % was accepted but should have been rejected', label;
END;
$fn$;

-- ---------------------------------------------------------------------------
-- 1. Required tables, constraints, indexes and triggers
-- ---------------------------------------------------------------------------

DO $block$
DECLARE
    missing text;
BEGIN
    SELECT string_agg(expected.name, ', ') INTO missing
    FROM (VALUES
        ('organizations'),
        ('app_users'),
        ('identity_records'),
        ('identity_names'),
        ('name_comparison_results'),
        ('identity_match_candidates'),
        ('identity_review_decisions'),
        ('schema_migrations')
    ) AS expected(name)
    WHERE NOT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = expected.name
    );

    IF missing IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: missing tables: %', missing;
    END IF;

    RAISE NOTICE 'PASS  all 8 required tables exist';
END;
$block$;

DO $block$
DECLARE
    missing text;
BEGIN
    SELECT string_agg(expected.name, ', ') INTO missing
    FROM (VALUES
        -- tenant and actors
        ('organizations_code_key'),
        ('organizations_code_check'),
        ('organizations_display_name_check'),
        ('app_users_org_id_uq'),
        ('app_users_organization_id_fkey'),
        ('app_users_display_name_check'),
        ('app_users_role_check'),
        -- canonical records and names
        ('identity_records_org_id_uq'),
        ('identity_records_org_external_ref_uq'),
        ('identity_records_organization_id_fkey'),
        ('identity_records_created_by_fkey'),
        ('identity_records_updated_by_fkey'),
        ('identity_records_external_ref_fmt'),
        ('identity_records_dob_plausible'),
        ('identity_records_status_check'),
        ('identity_records_gender_check'),
        ('identity_names_identity_record_id_fkey'),
        ('identity_names_full_name_fmt'),
        ('identity_names_given_name_fmt'),
        ('identity_names_family_name_fmt'),
        ('identity_names_normalized_fmt'),
        ('identity_names_phonetic_len'),
        ('identity_names_language_hint_len'),
        ('identity_names_primary_type'),
        ('identity_names_valid_window'),
        ('identity_names_script_check'),
        ('identity_names_name_type_check'),
        ('identity_names_romanization_source_check'),
        -- comparison evidence
        ('name_comparison_results_left_identity_name_id_fkey'),
        ('name_comparison_results_right_identity_name_id_fkey'),
        ('name_comparison_results_distinct_names'),
        ('name_comparison_results_score_consistency'),
        ('name_comparison_results_dictionary_object'),
        ('name_comparison_results_script_pair_check'),
        ('name_comparison_results_method_check'),
        ('name_comparison_results_score_check'),
        ('name_comparison_results_edit_distance_check'),
        ('name_comparison_results_compared_length_check'),
        ('name_comparison_results_variant_type_check'),
        ('name_comparison_results_explanation_check'),
        ('name_comparison_results_api_version_check'),
        ('name_comparison_results_trace_id_check'),
        -- candidates and review decisions
        ('identity_match_candidates_org_id_uq'),
        ('identity_match_candidates_organization_id_fkey'),
        ('identity_match_candidates_comparison_result_id_fkey'),
        ('identity_match_candidates_left_fk'),
        ('identity_match_candidates_right_fk'),
        ('identity_match_candidates_distinct_records'),
        ('identity_match_candidates_breakdown_object'),
        ('identity_match_candidates_match_status_check'),
        ('identity_match_candidates_overall_score_check'),
        ('identity_match_candidates_reason_check'),
        ('identity_review_decisions_org_id_uq'),
        ('identity_review_decisions_organization_id_fkey'),
        ('identity_review_decisions_candidate_fk'),
        ('identity_review_decisions_reviewer_fk'),
        ('identity_review_decisions_decision_check'),
        ('identity_review_decisions_reason_check'),
        ('identity_review_decisions_evidence_reference_check')
    ) AS expected(name)
    WHERE NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = 'public' AND c.conname = expected.name
    );

    IF missing IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: missing constraints/FKs: %', missing;
    END IF;

    RAISE NOTICE 'PASS  all required constraints and foreign keys exist';
END;
$block$;

DO $block$
DECLARE
    missing text;
BEGIN
    SELECT string_agg(expected.name, ', ') INTO missing
    FROM (VALUES
        ('app_users_org_idx'),
        ('identity_records_org_status_idx'),
        ('identity_names_primary_per_record_idx'),
        ('identity_names_record_idx'),
        ('identity_names_record_normalized_idx'),
        ('identity_names_normalized_idx'),
        ('identity_names_phonetic_idx'),
        ('name_comparison_results_left_idx'),
        ('name_comparison_results_right_idx'),
        ('name_comparison_results_created_idx'),
        ('name_comparison_results_method_idx'),
        ('identity_match_candidates_open_pair_idx'),
        ('identity_match_candidates_status_idx'),
        ('identity_match_candidates_comparison_idx'),
        ('identity_review_decisions_candidate_idx'),
        ('identity_review_decisions_org_decision_idx')
    ) AS expected(name)
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_indexes
        WHERE schemaname = 'public' AND indexname = expected.name
    );

    IF missing IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: missing indexes: %', missing;
    END IF;

    RAISE NOTICE 'PASS  all 16 approved indexes exist';
END;
$block$;

DO $block$
DECLARE
    missing text;
BEGIN
    SELECT string_agg(expected.name, ', ') INTO missing
    FROM (VALUES
        ('identity_records_set_updated_at'),
        ('identity_names_set_updated_at'),
        ('identity_match_candidates_set_updated_at')
    ) AS expected(name)
    WHERE NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = expected.name AND NOT tgisinternal
    );

    IF missing IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: missing updated_at triggers: %', missing;
    END IF;

    RAISE NOTICE 'PASS  all mutable tables have updated_at triggers';
END;
$block$;

-- ---------------------------------------------------------------------------
-- 2. Role, review and audit shape
-- ---------------------------------------------------------------------------

DO $block$
DECLARE
    missing text;
BEGIN
    SELECT string_agg(expected.column_name, ', ') INTO missing
    FROM (VALUES
        ('reviewer_id'),
        ('decision'),
        ('reason'),
        ('evidence_reference'),
        ('decided_at')
    ) AS expected(column_name)
    WHERE NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'identity_review_decisions'
          AND column_name = expected.column_name
    );

    IF missing IS NOT NULL THEN
        RAISE EXCEPTION 'FAIL: review/audit columns missing: %', missing;
    END IF;

    PERFORM pg_temp.assert_true(
        NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'identity_review_decisions'
              AND column_name = 'updated_at'
        ),
        'review decisions have no updated_at (append-only design)'
    );

    PERFORM pg_temp.assert_true(
        NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'name_comparison_results'
              AND column_name = 'updated_at'
        ),
        'comparison evidence has no updated_at (append-only evidence)'
    );
END;
$block$;

-- ---------------------------------------------------------------------------
-- 3. Seed counts and migration records
-- ---------------------------------------------------------------------------

SELECT pg_temp.assert_true(
    (SELECT count(*) FROM schema_migrations) = 3,
    'schema_migrations records 3 migrations'
);
SELECT pg_temp.assert_true(
    (SELECT array_agg(version ORDER BY version) FROM schema_migrations) = ARRAY[1, 2, 3],
    'schema_migrations versions are 1, 2, 3'
);
SELECT pg_temp.assert_true(
    (SELECT count(*) FROM schema_migrations
     WHERE filename IN ('M001_core_identity.sql',
                        'M002_comparison_evidence.sql',
                        'M003_review_workflow.sql')) = 3,
    'schema_migrations filenames are recorded'
);
SELECT pg_temp.assert_true((SELECT count(*) FROM organizations) = 1, 'seed organizations = 1');
SELECT pg_temp.assert_true((SELECT count(*) FROM app_users) = 2, 'seed app_users = 2');
SELECT pg_temp.assert_true((SELECT count(*) FROM identity_records) = 2, 'seed identity_records = 2');
SELECT pg_temp.assert_true((SELECT count(*) FROM identity_names) = 4, 'seed identity_names = 4');
SELECT pg_temp.assert_true(
    (SELECT count(*) FROM name_comparison_results) = 1,
    'seed name_comparison_results = 1'
);
SELECT pg_temp.assert_true(
    (SELECT count(*) FROM identity_match_candidates) = 1,
    'seed identity_match_candidates = 1'
);
SELECT pg_temp.assert_true(
    (SELECT count(*) FROM identity_review_decisions) = 1,
    'seed identity_review_decisions = 1'
);

-- ---------------------------------------------------------------------------
-- 4. Negative tests: invalid data must be rejected by the database
-- ---------------------------------------------------------------------------

-- Extra rows used only inside this transaction. They are rolled back below.
INSERT INTO organizations (id, code, display_name)
VALUES ('99999999-9999-4999-8999-999999999999', 'NEG-ORG', 'Negative Test Org');

INSERT INTO app_users (id, organization_id, display_name, role)
VALUES ('99999999-9999-4999-8999-999999999991',
        '99999999-9999-4999-8999-999999999999', 'Negative Reviewer', 'reviewer');

INSERT INTO identity_records (id, organization_id, external_ref)
VALUES ('88888888-8888-4888-8888-888888888881',
        '11111111-1111-4111-8111-111111111111', 'NEG-0001'),
       ('88888888-8888-4888-8888-888888888882',
        '11111111-1111-4111-8111-111111111111', 'NEG-0002');

INSERT INTO identity_names
    (id, identity_record_id, script, name_type, full_name, normalized_full_name, is_primary)
VALUES ('88888888-8888-4888-8888-888888888883',
        '88888888-8888-4888-8888-888888888881',
        'khmer', 'primary', 'Test Primary', 'test primary', true);

INSERT INTO identity_records (id, organization_id, external_ref)
VALUES ('99999999-9999-4999-8999-999999999992',
        '99999999-9999-4999-8999-999999999999', 'NEG-0003'),
       ('99999999-9999-4999-8999-999999999993',
        '99999999-9999-4999-8999-999999999999', 'NEG-0004');

INSERT INTO identity_match_candidates
    (id, organization_id, left_record_id, right_record_id, match_status)
VALUES ('99999999-9999-4999-8999-999999999994',
        '99999999-9999-4999-8999-999999999999',
        '99999999-9999-4999-8999-999999999992',
        '99999999-9999-4999-8999-999999999993',
        'pending');

-- Tenant and role rules
SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO organizations (code, display_name) VALUES ('bad code!', 'Bad')
$stmt$, '23514', 'organization code format is enforced');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO app_users (organization_id, display_name, role)
    VALUES ('11111111-1111-4111-8111-111111111111', 'Bad Role', 'superuser')
$stmt$, '23514', 'app_users.role is restricted to the approved roles');

-- Record rules
SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_records (organization_id, status)
    VALUES ('11111111-1111-4111-8111-111111111111', 'deleted')
$stmt$, '23514', 'identity_records.status is restricted');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_records (organization_id, external_ref)
    VALUES ('11111111-1111-4111-8111-111111111111', 'bad ref!')
$stmt$, '23514', 'identity_records.external_ref format is enforced');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_records (organization_id, date_of_birth)
    VALUES ('11111111-1111-4111-8111-111111111111', CURRENT_DATE + 1)
$stmt$, '23514', 'future date_of_birth is rejected');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_records (organization_id, gender)
    VALUES ('11111111-1111-4111-8111-111111111111', 'nonbinary')
$stmt$, '23514', 'identity_records.gender is restricted');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_records (organization_id, external_ref)
    VALUES ('11111111-1111-4111-8111-111111111111', 'STU-0001')
$stmt$, '23505', 'external_ref is unique per organization');

-- Name rules
SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_names
        (identity_record_id, script, name_type, full_name, normalized_full_name, is_primary)
    VALUES ('88888888-8888-4888-8888-888888888881',
            'khmer', 'alias', ' leading space', 'leading space', false)
$stmt$, '23514', 'name full_name rejects leading whitespace');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_names
        (identity_record_id, script, name_type, full_name, normalized_full_name, is_primary)
    VALUES ('88888888-8888-4888-8888-888888888881',
            'khmer', 'alias', E'bad\tname', 'bad name', false)
$stmt$, '23514', 'name full_name rejects control characters');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_names
        (identity_record_id, script, name_type, full_name, normalized_full_name, is_primary)
    VALUES ('88888888-8888-4888-8888-888888888881',
            'khmer', 'alias', 'Alias With Primary Flag', 'alias with primary flag', true)
$stmt$, '23514', 'name_type and is_primary must agree');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_names
        (identity_record_id, script, name_type, full_name, normalized_full_name, is_primary)
    VALUES ('88888888-8888-4888-8888-888888888881',
            'khmer', 'primary', 'Second Primary', 'second primary', true)
$stmt$, '23505', 'only one primary name per identity record');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_names
        (identity_record_id, script, name_type, full_name, normalized_full_name,
         is_primary, valid_from, valid_to)
    VALUES ('88888888-8888-4888-8888-888888888881',
            'khmer', 'alias', 'Bad Window', 'bad window', false,
            DATE '2026-01-01', DATE '2025-01-01')
$stmt$, '23514', 'name validity window end cannot precede start');

-- Comparison evidence rules
SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO name_comparison_results
        (left_name_input, right_name_input, normalized_left, normalized_right,
         script_pair, method, score, explanation)
    VALUES ('A', 'B', 'a', 'b', 'latin-latin', 'levenshtein', NULL, 'Missing score')
$stmt$, '23514', 'non-unavailable comparison requires a score');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO name_comparison_results
        (left_name_input, right_name_input, normalized_left, normalized_right,
         script_pair, method, score, explanation)
    VALUES ('A', 'B', 'a', 'b', 'latin-latin', 'unavailable', 50, 'Unexpected score')
$stmt$, '23514', 'unavailable comparison must not carry a score');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO name_comparison_results
        (left_name_input, right_name_input, normalized_left, normalized_right,
         script_pair, method, score, dictionary_entry, explanation)
    VALUES ('A', 'B', 'a', 'b', 'latin-latin', 'levenshtein', 50, '[]'::jsonb, 'Array entry')
$stmt$, '23514', 'dictionary_entry must be a JSON object');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO name_comparison_results
        (left_name_input, right_name_input, normalized_left, normalized_right,
         script_pair, method, score, explanation)
    VALUES ('A', 'B', 'a', 'b', 'latin-latin', 'levenshtein', 50, '')
$stmt$, '23514', 'comparison explanation cannot be empty');

-- Candidate rules
SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_match_candidates (organization_id, left_record_id, right_record_id)
    VALUES ('11111111-1111-4111-8111-111111111111',
            '88888888-8888-4888-8888-888888888881',
            '88888888-8888-4888-8888-888888888881')
$stmt$, '23514', 'candidate left and right records must differ');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_match_candidates (organization_id, left_record_id, right_record_id)
    VALUES ('11111111-1111-4111-8111-111111111111',
            '99999999-9999-4999-8999-999999999992',
            '33333333-3333-4333-8333-333333333331')
$stmt$, '23503', 'candidate cannot link a record from another organization');

INSERT INTO identity_match_candidates (organization_id, left_record_id, right_record_id)
VALUES ('11111111-1111-4111-8111-111111111111',
        '33333333-3333-4333-8333-333333333331',
        '33333333-3333-4333-8333-333333333332');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_match_candidates (organization_id, left_record_id, right_record_id)
    VALUES ('11111111-1111-4111-8111-111111111111',
            '33333333-3333-4333-8333-333333333332',
            '33333333-3333-4333-8333-333333333331')
$stmt$, '23505', 'only one open candidate per unordered record pair');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_match_candidates
        (organization_id, left_record_id, right_record_id, match_status)
    VALUES ('11111111-1111-4111-8111-111111111111',
            '88888888-8888-4888-8888-888888888881',
            '88888888-8888-4888-8888-888888888882', 'open')
$stmt$, '23514', 'candidate match_status is restricted');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_match_candidates
        (organization_id, left_record_id, right_record_id, overall_score)
    VALUES ('11111111-1111-4111-8111-111111111111',
            '88888888-8888-4888-8888-888888888881',
            '88888888-8888-4888-8888-888888888882', 101)
$stmt$, '23514', 'candidate overall_score is limited to 0-100');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_match_candidates
        (organization_id, left_record_id, right_record_id, score_breakdown)
    VALUES ('11111111-1111-4111-8111-111111111111',
            '88888888-8888-4888-8888-888888888881',
            '88888888-8888-4888-8888-888888888882', '[]'::jsonb)
$stmt$, '23514', 'candidate score_breakdown must be a JSON object');

-- Review decision rules
SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_review_decisions
        (organization_id, candidate_id, reviewer_id, decision, reason)
    VALUES ('11111111-1111-4111-8111-111111111111',
            '66666666-6666-4666-8666-666666666666',
            '22222222-2222-4222-8222-222222222222', 'maybe', 'Invalid outcome')
$stmt$, '23514', 'review decision is restricted to accepted/rejected/needs_info');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_review_decisions
        (organization_id, candidate_id, reviewer_id, decision, reason)
    VALUES ('11111111-1111-4111-8111-111111111111',
            '66666666-6666-4666-8666-666666666666',
            '22222222-2222-4222-8222-222222222222', 'rejected', '')
$stmt$, '23514', 'review reason cannot be empty');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_review_decisions
        (organization_id, candidate_id, reviewer_id, decision, reason)
    VALUES ('11111111-1111-4111-8111-111111111111',
            '66666666-6666-4666-8666-666666666666',
            '99999999-9999-4999-8999-999999999991', 'rejected', 'Wrong tenant')
$stmt$, '23503', 'reviewer must belong to the same organization as the decision');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_review_decisions
        (organization_id, candidate_id, reviewer_id, decision, reason)
    VALUES ('11111111-1111-4111-8111-111111111111',
            '99999999-9999-4999-8999-999999999994',
            '22222222-2222-4222-8222-222222222222', 'rejected', 'Wrong tenant')
$stmt$, '23503', 'candidate must belong to the same organization as the decision');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_review_decisions
        (organization_id, candidate_id, reviewer_id, decision, reason, evidence_reference)
    VALUES ('11111111-1111-4111-8111-111111111111',
            '66666666-6666-4666-8666-666666666666',
            '22222222-2222-4222-8222-222222222222', 'rejected', 'Long reference',
            repeat('x', 513))
$stmt$, '23514', 'evidence_reference is limited to 512 characters');

SELECT pg_temp.assert_rejects($stmt$
    INSERT INTO identity_review_decisions
        (organization_id, candidate_id, decision, reason)
    VALUES ('11111111-1111-4111-8111-111111111111',
            '66666666-6666-4666-8666-666666666666', 'rejected', 'Missing reviewer')
$stmt$, '23502', 'reviewer_id is required');

-- Audit history protects the reviewer actor from deletion.
SELECT pg_temp.assert_rejects($stmt$
    DELETE FROM app_users WHERE id = '22222222-2222-4222-8222-222222222222'
$stmt$, '23001', 'review history restricts deletion of the reviewer actor');

-- ---------------------------------------------------------------------------
-- 5. Positive relationship, cascade and updated_at checks
-- ---------------------------------------------------------------------------

DO $block$
DECLARE
    previous timestamptz;
BEGIN
    SELECT updated_at INTO previous
    FROM identity_records
    WHERE id = '33333333-3333-4333-8333-333333333332';

    UPDATE identity_records SET status = status
    WHERE id = '33333333-3333-4333-8333-333333333332';

    PERFORM pg_temp.assert_true(
        (SELECT updated_at > previous
         FROM identity_records
         WHERE id = '33333333-3333-4333-8333-333333333332'),
        'identity_records updated_at trigger fires on update'
    );
END;
$block$;

DO $block$
DECLARE
    previous timestamptz;
BEGIN
    SELECT updated_at INTO previous
    FROM identity_names
    WHERE id = '44444444-4444-4444-8444-444444444441';

    UPDATE identity_names SET full_name = full_name
    WHERE id = '44444444-4444-4444-8444-444444444441';

    PERFORM pg_temp.assert_true(
        (SELECT updated_at > previous
         FROM identity_names
         WHERE id = '44444444-4444-4444-8444-444444444441'),
        'identity_names updated_at trigger fires on update'
    );
END;
$block$;

DO $block$
DECLARE
    previous timestamptz;
BEGIN
    SELECT updated_at INTO previous
    FROM identity_match_candidates
    WHERE id = '66666666-6666-4666-8666-666666666666';

    UPDATE identity_match_candidates SET reason = reason
    WHERE id = '66666666-6666-4666-8666-666666666666';

    PERFORM pg_temp.assert_true(
        (SELECT updated_at > previous
         FROM identity_match_candidates
         WHERE id = '66666666-6666-4666-8666-666666666666'),
        'identity_match_candidates updated_at trigger fires on update'
    );
END;
$block$;

DO $block$
DECLARE
    remaining_candidates integer;
    remaining_decisions integer;
BEGIN
    INSERT INTO identity_review_decisions
        (id, organization_id, candidate_id, reviewer_id, decision, reason)
    VALUES ('99999999-9999-4999-8999-999999999995',
            '99999999-9999-4999-8999-999999999999',
            '99999999-9999-4999-8999-999999999994',
            '99999999-9999-4999-8999-999999999991', 'rejected', 'Cascade check');

    DELETE FROM identity_records
    WHERE id = '99999999-9999-4999-8999-999999999992';

    SELECT count(*) INTO remaining_candidates
    FROM identity_match_candidates
    WHERE id = '99999999-9999-4999-8999-999999999994';

    SELECT count(*) INTO remaining_decisions
    FROM identity_review_decisions
    WHERE id = '99999999-9999-4999-8999-999999999995';

    PERFORM pg_temp.assert_true(
        remaining_candidates = 0,
        'deleting a record cascades to its candidate rows'
    );
    PERFORM pg_temp.assert_true(
        remaining_decisions = 0,
        'deleting a candidate cascades to its review decisions'
    );
END;
$block$;

ROLLBACK;

\echo 'PASS: all W4-03 database acceptance checks completed.'
