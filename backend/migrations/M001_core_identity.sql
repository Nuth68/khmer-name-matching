-- M001_core_identity.sql — tenant, actors and canonical record/name forms
-- ============================================================================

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
