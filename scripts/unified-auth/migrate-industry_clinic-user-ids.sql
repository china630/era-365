-- industry_clinic: align User.id (and FKs) to orchestrator User.id
-- STATUS: Production primary data migrated manually 2026-12-29 (35 users + Practitioner.user_id + user_logins).
-- Keep this script for staging DR / new environments only. Idempotent when map is empty.
-- Dry-run: see README.md count queries.

BEGIN;

CREATE TABLE IF NOT EXISTS _auth_user_id_map (
  old_id text PRIMARY KEY,
  new_id uuid NOT NULL,
  orch_user_id uuid NOT NULL,
  migrated_at timestamptz NOT NULL DEFAULT now()
);

-- Example FK updates (execute only after map is populated — do not auto-generate prod UUIDs):
-- UPDATE practitioners p SET user_id = m.new_id::text FROM _auth_user_id_map m WHERE p.user_id = m.old_id;
-- UPDATE user_logins l SET user_id = m.new_id::text FROM _auth_user_id_map m WHERE l.user_id = m.old_id;
-- UPDATE users u SET id = m.new_id::text FROM _auth_user_id_map m WHERE u.id = m.old_id;

-- VERIFY (abort apply if non-zero):
-- SELECT COUNT(*) FROM practitioners p
--   LEFT JOIN users u ON u.id = p.user_id
--   WHERE p.user_id IS NOT NULL AND u.id IS NULL;

ROLLBACK; -- remove and use COMMIT only after verified maintenance window