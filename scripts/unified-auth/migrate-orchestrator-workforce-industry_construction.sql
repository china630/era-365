-- era_orchestrator: remap workforce satellite_user_id after industry_construction PK migration
-- Database: era_orchestrator (not industry_construction)
-- RUN VIA: node scripts/unified-auth/orchestrator-workforce-remap.mjs (loads CSV map — this file alone does NOT populate _auth_user_id_map).
-- Export map BEFORE satellite apply: node scripts/unified-auth/export-auth-user-id-map.mjs
-- Satellite key: industry_construction
-- Also updates user_staff_satellite_imports.label third segment (idempotency marker — not a join key; see README).
-- Idempotency: second run updates 0 rows when satellite_user_id already equals new_id::text.

BEGIN;

CREATE TEMP TABLE _auth_user_id_map (
  old_id text PRIMARY KEY,
  new_id uuid NOT NULL
) ON COMMIT DROP;

UPDATE workforce_assignments w
SET satellite_user_id = m.new_id::text
FROM _auth_user_id_map m
WHERE w.satellite_key = 'industry_construction'
  AND w.satellite_user_id IS NOT NULL
  AND w.satellite_user_id = m.old_id;

UPDATE workforce_role_bindings w
SET satellite_user_id = m.new_id::text
FROM _auth_user_id_map m
WHERE w.satellite_key = 'industry_construction'
  AND w.satellite_user_id IS NOT NULL
  AND w.satellite_user_id = m.old_id;

SELECT COUNT(*)::bigint AS workforce_assignments_still_on_old_local_ids
FROM workforce_assignments w
JOIN _auth_user_id_map m ON w.satellite_user_id = m.old_id
WHERE w.satellite_key = 'industry_construction';

SELECT COUNT(*)::bigint AS workforce_role_bindings_still_on_old_local_ids
FROM workforce_role_bindings w
JOIN _auth_user_id_map m ON w.satellite_user_id = m.old_id
WHERE w.satellite_key = 'industry_construction';

COMMIT;
