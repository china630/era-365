-- industry_fnb_pos — User.id UUID alignment (ADR §4.1). See README.md dry-run counts.
-- Populate _auth_user_id_map before FK updates. Idempotent per old_id.

BEGIN;

CREATE TABLE IF NOT EXISTS _auth_user_id_map (
  old_id text PRIMARY KEY,
  new_id uuid NOT NULL,
  orch_user_id uuid NOT NULL,
  migrated_at timestamptz NOT NULL DEFAULT now()
);

-- UPDATE satellite_audit_logs ... user_id
-- UPDATE staff_roster ... (no user_id; link via cp_employment_id)

ROLLBACK;