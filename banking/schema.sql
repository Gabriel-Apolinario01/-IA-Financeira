-- Run as migration owner. Runtime role must be NOSUPERUSER NOBYPASSRLS.
CREATE TABLE IF NOT EXISTS bank_connections (
    reference uuid PRIMARY KEY,
    owner_id text NOT NULL,
    item_id uuid UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bank_connections_owner ON bank_connections(owner_id);

CREATE TABLE IF NOT EXISTS bank_snapshots (
    reference uuid PRIMARY KEY REFERENCES bank_connections ON DELETE CASCADE,
    owner_id text NOT NULL,
    institution text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz,
    ciphertext bytea NOT NULL
);
ALTER TABLE bank_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_snapshots FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bank_owner ON bank_snapshots;
CREATE POLICY bank_owner ON bank_snapshots
    USING (owner_id = current_setting('las.owner', true))
    WITH CHECK (owner_id = current_setting('las.owner', true));

CREATE TABLE IF NOT EXISTS bank_permissions (
    owner_id text PRIMARY KEY,
    grants jsonb NOT NULL,
    memory bytea
);
ALTER TABLE bank_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_permissions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bank_preferences_owner ON bank_permissions;
CREATE POLICY bank_preferences_owner ON bank_permissions
    USING (owner_id = current_setting('las.owner', true))
    WITH CHECK (owner_id = current_setting('las.owner', true));

CREATE TABLE IF NOT EXISTS bank_webhook_receipts (
    event_id uuid PRIMARY KEY,
    reference uuid NOT NULL REFERENCES bank_connections ON DELETE CASCADE,
    received_at timestamptz NOT NULL DEFAULT now()
);
