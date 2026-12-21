CREATE TABLE IF NOT EXISTS workspaces (
  owner_id TEXT PRIMARY KEY NOT NULL,
  generation TEXT NOT NULL,
  state_json TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  processed_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  owner_id TEXT NOT NULL,
  bucket TEXT NOT NULL,
  window_start BIGINT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_id, bucket)
);

-- Shared authority for active generations; the bank runtime may read only the view.
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS bank_required boolean NOT NULL DEFAULT false;
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS bank_store uuid;
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS bank_profile text;
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS bank_closing text CHECK (bank_closing IN ('clear','delete-account'));
CREATE OR REPLACE VIEW las_bank_access AS
  SELECT encode(sha256(convert_to(owner_id, 'UTF8')), 'hex') AS subject, generation, bank_closing,
         bank_store, bank_profile, bank_required
  FROM workspaces;
