-- M002_comparison_evidence.sql — explainable algorithm output
-- ============================================================================
-- Ad-hoc name-comparison API calls are not persisted by default. Rows here
-- exist only when a comparison is explicitly retained as review evidence.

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
