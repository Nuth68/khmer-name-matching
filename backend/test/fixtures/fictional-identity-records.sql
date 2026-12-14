-- Fictional identity records for local backup/restore verification.
--
-- Every value below is invented demo data. It is intentionally not derived
-- from a real student, patient or national identity record.
--
-- Usage (after `npm run db:migrate`):
--   psql -v ON_ERROR_STOP=1 -f test/fixtures/fictional-identity-records.sql
--
-- Fixed UUIDs keep counts and foreign keys reproducible between runs.

BEGIN;

INSERT INTO organizations (id, code, display_name) VALUES
    ('11111111-1111-4111-8111-111111111111', 'DEMO-SCH', 'Demo School')
ON CONFLICT (id) DO NOTHING;

INSERT INTO app_users (id, organization_id, display_name, role) VALUES
    ('22222222-2222-4222-8222-222222222221', '11111111-1111-4111-8111-111111111111', 'Demo Operator', 'operator'),
    ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 'Demo Reviewer', 'reviewer')
ON CONFLICT (id) DO NOTHING;

INSERT INTO identity_records
    (id, organization_id, external_ref, status, date_of_birth, gender, created_by)
VALUES
    ('33333333-3333-4333-8333-333333333331', '11111111-1111-4111-8111-111111111111',
     'STU-0001', 'active', '2003-05-15', 'female', '22222222-2222-4222-8222-222222222221'),
    ('33333333-3333-4333-8333-333333333332', '11111111-1111-4111-8111-111111111111',
     'STU-0002', 'review', '2004-01-12', 'female', '22222222-2222-4222-8222-222222222221')
ON CONFLICT (id) DO NOTHING;

INSERT INTO identity_names
    (id, identity_record_id, script, name_type, full_name, normalized_full_name,
     phonetic_key, is_primary)
VALUES
    ('44444444-4444-4444-8444-444444444441', '33333333-3333-4333-8333-333333333331',
     'khmer', 'primary', 'សុខ ដារ៉ា', 'សុខ ដារ៉ា', NULL, true),
    ('44444444-4444-4444-8444-444444444442', '33333333-3333-4333-8333-333333333331',
     'latin', 'transliteration', 'Sok Dara', 'sok dara', NULL, false),
    ('44444444-4444-4444-8444-444444444443', '33333333-3333-4333-8333-333333333332',
     'khmer', 'primary', 'សុខ ដារ៉ា', 'សុខ ដារ៉ា', NULL, true),
    ('44444444-4444-4444-8444-444444444444', '33333333-3333-4333-8333-333333333332',
     'latin', 'transliteration', 'Sokh Dara', 'sokh dara', NULL, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO name_comparison_results
    (id, left_identity_name_id, right_identity_name_id,
     left_name_input, right_name_input, normalized_left, normalized_right,
     script_pair, method, score, matched_variant, variant_type,
     dictionary_entry, explanation, api_version, trace_id)
VALUES
    ('55555555-5555-4555-8555-555555555555',
     '44444444-4444-4444-8444-444444444441',
     '44444444-4444-4444-8444-444444444444',
     'សុខ ដារ៉ា', 'Sokh Dara', 'សុខ ដារ៉ា', 'sokh dara',
     'khmer-latin', 'dictionary-assisted', 93,
     'Sokh', 'spelling-candidate',
     '{"khmer": "សុខ", "latin": ["Sok", "Sokh"]}'::jsonb,
     'Fictional demo evidence: Khmer សុខ matched Latin variant Sokh; spelling variant only.',
     'v1', 'demo-trace-3001')
ON CONFLICT (id) DO NOTHING;

INSERT INTO identity_match_candidates
    (id, organization_id, left_record_id, right_record_id, comparison_result_id,
     match_status, overall_score, score_breakdown, reason, created_by)
VALUES
    ('66666666-6666-4666-8666-666666666666',
     '11111111-1111-4111-8111-111111111111',
     '33333333-3333-4333-8333-333333333331',
     '33333333-3333-4333-8333-333333333332',
     '55555555-5555-4555-8555-555555555555',
     'rejected', 93.00, '{"name": 93}'::jsonb,
     'Fictional demo pair: names are similar but dates of birth differ.',
     '22222222-2222-4222-8222-222222222221')
ON CONFLICT (id) DO NOTHING;

INSERT INTO identity_review_decisions
    (id, organization_id, candidate_id, reviewer_id, decision, reason, decided_at)
VALUES
    ('77777777-7777-4777-8777-777777777777',
     '11111111-1111-4111-8111-111111111111',
     '66666666-6666-4666-8666-666666666666',
     '22222222-2222-4222-8222-222222222222',
     'rejected',
     'Fictional only: dates of birth conflict (2003-05-15 vs 2004-01-12). No merge.',
     '2026-12-04T10:30:00Z')
ON CONFLICT (id) DO NOTHING;

COMMIT;
