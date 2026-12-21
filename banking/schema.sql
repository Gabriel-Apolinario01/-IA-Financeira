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

ALTER TABLE bank_connections ADD COLUMN IF NOT EXISTS token_valid_until timestamptz;
ALTER TABLE bank_connections ADD COLUMN IF NOT EXISTS revoked_at timestamptz;
ALTER TABLE bank_connections ADD COLUMN IF NOT EXISTS state text CHECK (state IN ('ready','expired','pending','unavailable','revoked'));
ALTER TABLE bank_connections ADD COLUMN IF NOT EXISTS institution text;
ALTER TABLE bank_connections ADD COLUMN IF NOT EXISTS consent_expires_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS bank_reference_owner ON bank_connections(reference,owner_id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='bank_snapshots'::regclass AND conname='bank_snapshot_owner_fk') THEN
    ALTER TABLE bank_snapshots ADD CONSTRAINT bank_snapshot_owner_fk FOREIGN KEY (reference,owner_id)
      REFERENCES bank_connections(reference,owner_id) ON DELETE CASCADE;
  END IF;
END $$;
ALTER TABLE bank_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_connections FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bank_connection_owner ON bank_connections;
CREATE POLICY bank_connection_owner ON bank_connections USING (owner_id=current_setting('las.owner',true))
  WITH CHECK (owner_id=current_setting('las.owner',true));
-- Only the signed webhook sets these exact-match routing keys. No unscoped list access.
DROP POLICY IF EXISTS bank_event_route ON bank_connections;
CREATE POLICY bank_event_route ON bank_connections FOR SELECT USING (
  nullif(current_setting('las.owner',true),'') IS NULL AND (
    item_id=nullif(current_setting('las.event_item',true),'')::uuid OR
    (current_setting('las.profile',true) IN ('sandbox','synthetic') AND item_id IS NULL
      AND reference=nullif(current_setting('las.event_ref',true),'')::uuid)));
ALTER TABLE bank_webhook_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_webhook_receipts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bank_receipt_owner ON bank_webhook_receipts;
CREATE POLICY bank_receipt_owner ON bank_webhook_receipts USING (
  EXISTS (SELECT 1 FROM bank_connections c WHERE c.reference=bank_webhook_receipts.reference
    AND c.owner_id=current_setting('las.owner',true)));

-- The migration owner provisions this once. Existing databases belong to the original Sandbox.
CREATE TABLE IF NOT EXISTS bank_deployment (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  profile text NOT NULL CHECK(profile IN ('sandbox','synthetic','personal')),
  store_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()
);
ALTER TABLE bank_deployment DROP CONSTRAINT IF EXISTS bank_deployment_profile_check;
ALTER TABLE bank_deployment ADD CONSTRAINT bank_deployment_profile_check CHECK(profile IN ('sandbox','synthetic','personal'));
INSERT INTO bank_deployment(singleton,profile) VALUES (true,'sandbox') ON CONFLICT DO NOTHING;
