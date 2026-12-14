-- Row counts used by the T293 backup/restore check.
-- All rows are fictional; see test/fixtures/fictional-identity-records.sql.

SELECT 'schema_migrations' AS table_name, count(*) AS rows FROM schema_migrations
UNION ALL
SELECT 'organizations', count(*) FROM organizations
UNION ALL
SELECT 'app_users', count(*) FROM app_users
UNION ALL
SELECT 'identity_records', count(*) FROM identity_records
UNION ALL
SELECT 'identity_names', count(*) FROM identity_names
UNION ALL
SELECT 'name_comparison_results', count(*) FROM name_comparison_results
UNION ALL
SELECT 'identity_match_candidates', count(*) FROM identity_match_candidates
UNION ALL
SELECT 'identity_review_decisions', count(*) FROM identity_review_decisions
ORDER BY table_name;
