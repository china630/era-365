-- industry_banking (era-bank) — OpsUser.id UUID alignment.
-- FKs: ops_sessions.ops_user_id, ops_action_logs.ops_user_id, satellite_audit_logs.user_id

BEGIN;
CREATE TABLE IF NOT EXISTS _auth_user_id_map (
  old_id text PRIMARY KEY,
  new_id uuid NOT NULL,
  orch_user_id uuid NOT NULL,
  migrated_at timestamptz NOT NULL DEFAULT now()
);
-- UPDATE ops_sessions ...
ROLLBACK;