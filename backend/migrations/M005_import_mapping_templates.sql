CREATE TABLE import_mapping_templates (
    organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    signature text NOT NULL CHECK (signature ~ '^[a-f0-9]{64}$'),
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
    fields jsonb NOT NULL CHECK (jsonb_typeof(fields) = 'array'),
    PRIMARY KEY (organization_id, signature, name)
);
