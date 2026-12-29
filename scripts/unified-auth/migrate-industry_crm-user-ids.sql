-- industry_crm — User.id UUID alignment. FKs include leads.owner_id, user_telephony_extension, user_group_member, satellite_audit_logs.
-- Dry-run: scripts/unified-auth/README.md

BEGIN;
CREATE TABLE IF NOT EXISTS _auth_user_id_map (
  old_id text PRIMARY KEY,
  new_id uuid NOT NULL,
  orch_user_id uuid NOT NULL,
  migrated_at timestamptz NOT NULL DEFAULT now()
);
ROLLBACK;