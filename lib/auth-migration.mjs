import { getMigrations } from 'better-auth/db/migration';

export async function migrateEmailAuth(pool, auth) {
  await (await getMigrations(auth.options)).runMigrations();
  // Revocation must commit with the policy change, including on a server crash.
  await pool.query(`
    ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS email_user_id text GENERATED ALWAYS AS
      (CASE WHEN left(owner_id, 6) = 'email:' THEN substr(owner_id, 7) END) STORED
      REFERENCES "user"(id) ON DELETE CASCADE;
    ALTER TABLE rate_limits ADD COLUMN IF NOT EXISTS email_user_id text GENERATED ALWAYS AS
      (CASE WHEN left(owner_id, 6) = 'email:' THEN substr(owner_id, 7)
            WHEN left(owner_id, 9) = 'ai:email:' THEN substr(owner_id, 10)
            WHEN bucket = 'account-security' THEN owner_id END) STORED
      REFERENCES "user"(id) ON DELETE CASCADE;
    CREATE UNIQUE INDEX IF NOT EXISTS las_two_factor_owner ON "twoFactor" ("userId");
    CREATE OR REPLACE FUNCTION las_revoke_on_factor_change() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      DELETE FROM session WHERE "userId" = NEW.id;
      DELETE FROM verification WHERE value = NEW.id;
      RETURN NEW;
    END $$;
    CREATE OR REPLACE TRIGGER las_factor_changed AFTER UPDATE OF "twoFactorEnabled" ON "user"
    FOR EACH ROW WHEN (COALESCE(OLD."twoFactorEnabled", false) <> COALESCE(NEW."twoFactorEnabled", false))
    EXECUTE FUNCTION las_revoke_on_factor_change();
    CREATE OR REPLACE FUNCTION las_invalidate_password_proofs() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      DELETE FROM verification WHERE value = NEW."userId";
      RETURN NEW;
    END $$;
    CREATE OR REPLACE TRIGGER las_password_changed AFTER UPDATE OF password ON account
    FOR EACH ROW WHEN (OLD.password IS DISTINCT FROM NEW.password)
    EXECUTE FUNCTION las_invalidate_password_proofs();
  `);
}
