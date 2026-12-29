# Unified auth — satellite `User.id` ↔ orchestrator UUID

Primary-key alignment for industry satellites (ADR `docs/adr/unified-auth-and-sessions.md` §4.1).

- **Production clinic (`industry_clinic`):** user PK + FK cascade applied manually on 2026-12-29 (35 users). No script re-run required for that org.
- **New hires:** application code sets `User.id = control_plane_user_id = orchestrator User.id` on every `STAFF_PROVISIONED` create (satellite-kit `applyStaffProvisionLocalUser`).
- **Legacy rows:** local `cuid` primary keys without migration are deactivated on reprovision (`STAFF_PROVISION_LEGACY_LOCAL_USER_ID`) until the SQL bundle runs.

## Dry-run counts (per database)

Run on the satellite Postgres **before** apply. Replace nothing; read-only.

```sql
-- Users still on local cuid-style ids (not orchestrator UUID)
SELECT COUNT(*) AS local_pk_users
FROM users u
WHERE u.id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';

-- Rows with control_plane_user_id set but PK still local (pre-migration drift)
SELECT COUNT(*) AS cp_id_pk_mismatch
FROM users u
WHERE u.control_plane_user_id IS NOT NULL
  AND u.id <> u.control_plane_user_id::text;

-- Active staff that would fail login (no row where id = session sub)
SELECT COUNT(*) AS active_without_orch_pk
FROM users u
WHERE u.status = 'ACTIVE'
  AND u.control_plane_user_id IS NOT NULL
  AND u.id <> u.control_plane_user_id::text;
```

Table name `users` matches Prisma `@@map("users")` on most satellites; bank ops uses `ops_users` — see per-satellite script headers.

## Apply scripts (idempotent design, **do not run from CI**)

| Satellite | Script | Staff model |
|-----------|--------|-------------|
| Clinic | `migrate-industry_clinic-user-ids.sql` | `users` — **prod done 2026-12-29** |
| F&B POS | `migrate-industry_fnb_pos-user-ids.sql` | `users` |
| Retail | `migrate-industry_retail-user-ids.sql` | `users` |
| CRM | `migrate-industry_crm-user-ids.sql` | `users` |
| Wholesale | `migrate-industry_wholesale-user-ids.sql` | `users` |
| Logistics | `migrate-industry_logistics-user-ids.sql` | `users` |
| Construction | `migrate-industry_construction-user-ids.sql` | `users` |
| Auto service | `migrate-industry_auto_service-user-ids.sql` | `users` |
| Bank ops | `migrate-industry_banking-ops-user-ids.sql` | `ops_users` |
| Hotel | N/A (already `@default(uuid())`; provisioning sets orch id) | `users` |
| Finance | N/A (`User` already `@db.Uuid`) | `users` |

Each `migrate-*.sql` documents FK tables for that satellite. Populate `_auth_user_id_map` from orchestrator employment + email join (ADR §4.1 step 2) before `UPDATE` FKs.

Credential/hash migration remains `era-orchestrator/scripts/migrate-staff-credentials-from-satellites.ts` (runbook `docs/runbooks/unified-auth-staff-credential-migration.md`).