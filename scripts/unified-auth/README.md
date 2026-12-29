# Unified auth — satellite `User.id` ↔ orchestrator UUID

Primary-key alignment for industry satellites and Finance (ADR `docs/adr/unified-auth-and-sessions.md` §4.1).

- **Production clinic (`industry_clinic`):** PK migration applied manually **2026-12-29** (35 users). Script kept for staging/DR; idempotent when map is empty.
- **New hires:** `User.id = controlPlaneUserId = orchestrator User.id` on every `STAFF_PROVISIONED` create (`applyStaffProvisionLocalUser`).
- **Legacy rows (transition):** session code uses `id OR controlPlaneUserId` until prod SQL is verified; reprovision sets `controlPlaneUserId` from orchestrator (no deactivation for PK drift).

## Execution order (prod maintenance window)

Run **one satellite at a time** in this order (quietest load first; **F&B last**):

1. **CRM** — `industry_crm` — `migrate-industry_crm-user-ids.sql`
2. **Retail** — `industry_retail` — `migrate-industry_retail-user-ids.sql`
3. **Hotel** — `industry_hotel` — `migrate-industry_hotel-user-ids.sql`
4. **Finance** — `erafinance` — `migrate-finance-user-ids.sql` (**refresh tokens invalid** — all users re-login)
5. **F&B POS** — `industry_fnb_pos` — `migrate-industry_fnb_pos-user-ids.sql`

**Also scripted (same playbook, schedule with ops):** wholesale, logistics, construction, auto-service, bank ops, clinic (re-run only on non-prod).

### Before each database

```bash
pg_dump -Fc -h "$PGHOST" -U "$PGUSER" -d "$DBNAME" -f "backup-${DBNAME}-$(date -u +%Y%m%dT%H%M%SZ).dump"
```

Run matching `*-dryrun.sql` and archive counts.

### Apply

```bash
psql -h "$PGHOST" -U "$PGUSER" -d "$DBNAME" -v ON_ERROR_STOP=1 -f scripts/unified-auth/migrate-<name>.sql
```

**Finance:** edit `migrate-finance-user-ids.sql` — fill `_finance_email_orch_map` `VALUES` from orchestrator user export (email → `User.id`).

**Industry satellites:** map is built from `users.control_plane_user_id` where `id <> control_plane_user_id` (hotel: `"User"` table, uuid PK).

### Verification (per DB)

1. Final `SELECT` in script: `remaining_pk_mismatch` **must be 0**.
2. Dry-run union: all per-column counts **0** for rows still pointing at old PKs.
3. JWT smoke: staff login → `GET /api/auth/me` → `id` equals orchestrator `sub`.
4. Checklist row below: Prod SQL + Verified.

Regenerate column lists from Prisma after schema changes:

```bash
node scripts/unified-auth/generate-migrate-sql.mjs
```

## Migration checklist

| Satellite | DB | Apply script | Dry-run |
|-----------|-----|--------------|---------|
| CRM | `industry_crm` | `migrate-industry_crm-user-ids.sql` | `migrate-industry_crm-user-ids-dryrun.sql` |
| Retail | `industry_retail` | `migrate-industry_retail-user-ids.sql` | `migrate-industry_retail-user-ids-dryrun.sql` |
| Hotel | `industry_hotel` | `migrate-industry_hotel-user-ids.sql` | `migrate-industry_hotel-user-ids-dryrun.sql` |
| Finance | `erafinance` | `migrate-finance-user-ids.sql` | `migrate-finance-user-ids-dryrun.sql` |
| F&B | `industry_fnb_pos` | `migrate-industry_fnb_pos-user-ids.sql` | `migrate-industry_fnb_pos-user-ids-dryrun.sql` |
| Wholesale | `industry_wholesale` | `migrate-industry_wholesale-user-ids.sql` | `…-dryrun.sql` |
| Logistics | `industry_logistics` | `migrate-industry_logistics-user-ids.sql` | `…-dryrun.sql` |
| Construction | `industry_construction` | `migrate-industry_construction-user-ids.sql` | `…-dryrun.sql` |
| Auto service | `industry_auto_service` | `migrate-industry_auto_service-user-ids.sql` | `…-dryrun.sql` |
| Bank ops | `industry_banking` | `migrate-industry_banking-ops-user-ids.sql` | `…-dryrun.sql` |
| Clinic | `industry_clinic` | `migrate-industry_clinic-user-ids.sql` | `…-dryrun.sql` (prod done 2026-12-29) |

| Satellite | Prod SQL | Verified |
|-----------|----------|----------|
| Clinic | **2026-12-29** | _ops_ |
| CRM | | |
| Retail | | |
| Hotel | | |
| Finance | | |
| F&B | | |
| _others_ | | |

Remove `controlPlaneUserId` OR fallback in app code **only after** Verified — separate PR per satellite.

## Global dry-run counts

```sql
SELECT COUNT(*) AS local_pk_users
FROM users u
WHERE u.id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';

SELECT COUNT(*) AS cp_id_pk_mismatch
FROM users u
WHERE u.control_plane_user_id IS NOT NULL
  AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text;
```

Hotel: use `"User"` instead of `users`. Bank: `ops_users`. Finance: compare `users.id` to orchestrator map (no `control_plane_user_id`).

Credential hash migration: `era-orchestrator/scripts/migrate-staff-credentials-from-satellites.ts` — `docs/runbooks/unified-auth-staff-credential-migration.md`.

**Do not run apply scripts from CI.**