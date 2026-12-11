-- M003_review_workflow.sql — duplicate queue and append-only human decisions
-- ============================================================================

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
