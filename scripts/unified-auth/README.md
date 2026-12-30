# Unified auth — satellite `User.id` ↔ orchestrator UUID

Primary-key alignment for **industry** satellites (ADR `docs/adr/unified-auth-and-sessions.md` §4.1).

- **Production clinic (`industry_clinic`):** PK migration applied manually **2026-12-29** (35 users). Script kept for staging/DR; idempotent when map is empty.
- **New hires:** `User.id = controlPlaneUserId = orchestrator User.id` on every `STAFF_PROVISIONED` create (`applyStaffProvisionLocalUser`).
- **Legacy rows (transition):** session code uses `id OR controlPlaneUserId` until prod SQL is verified; reprovision sets `controlPlaneUserId` from orchestrator (no deactivation for PK drift).

## Finance: separate procedure, see audit chain

**Do not use** any removed `migrate-finance-user-ids.sql` from this PR — it was unsafe (wrong FK/`users.id` order, permanent `_auth_user_id_map`, ignored JSON `audit_logs.new_values` and `dual_approval_requests.approver_ids`). Finance `audit_logs.user_id` participates in the **HMAC audit hash chain**; bulk `UPDATE` without a chain-aware reseal breaks verify → `audit-chain-cron` (06:00) → **`HARD_BLOCK_PLATFORM`**.

**erafinance** user PK alignment was applied **2026-12-29** in production via a **separate procedure** (orchestrator email map + audit **HMAC reseal**). It is **not** generated in this folder. Do not resurrect the removed bulk SQL from PR #243.

**Satellite audit logs:** `satellite_audit_logs.user_id` is hashed in `integrity_hash` **without** embedding `user_id` in the payload — updating `user_id` on industry satellites does **not** require an audit reseal (unlike Finance `audit_logs`).

## Orchestrator control-plane DB

This folder has **no** script to rewrite orchestrator `users.id`. Orchestrator `audit_logs` (and related chained audit) hash payloads that include **`user_id`** (`createChainedAuditLog` in `era-orchestrator/apps/api/src/audit/audit-chain.ts`) — same class of risk as Finance: **do not** bulk-update `users.id` or `audit_logs.user_id` on the control-plane database without an audit-chain reseal playbook.

## Execution order (prod maintenance window)

Run **one industry database at a time** in this order (quietest load first; **F&B last**):

1. **CRM** — `industry_crm` — `migrate-industry_crm-user-ids.sql`
2. **Retail** — `industry_retail` — `migrate-industry_retail-user-ids.sql`
3. **Hotel** — `industry_hotel` — `migrate-industry_hotel-user-ids.sql`
4. **F&B POS** — `industry_fnb_pos` — `migrate-industry_fnb_pos-user-ids.sql`

**Also scripted (same playbook, schedule with ops):** wholesale, logistics, construction, auto-service, bank ops, clinic (re-run only on non-prod).

### Before each database

```bash
pg_dump -Fc -h "$PGHOST" -U "$PGUSER" -d "$DBNAME" -f "backup-${DBNAME}-$(date -u +%Y%m%dT%H%M%SZ).dump"
```

Run matching `*-dryrun.sql` and archive counts.

### Apply (satellite DB only)

```bash
psql -h "$PGHOST" -U "$PGUSER" -d "$DBNAME" -v ON_ERROR_STOP=1 -f scripts/unified-auth/migrate-<name>.sql
```

**Industry satellites:** map is built from `"User".control_plane_user_id` (Prisma `User`, quoted in SQL) where `id::text` is distinct from `control_plane_user_id::text`.

### Orchestrator workforce remap (required after each satellite apply)

The satellite script prints `auth_user_id_map_export` rows during the transaction. **Capture the map before you rely on orchestrator SQL alone** — `migrate-orchestrator-workforce-*.sql` does not insert into `_auth_user_id_map`.

**Order (do not skip):**

1. **Export map** (while mismatches still exist, or from psql output saved during apply):

Run CLIs from the **monorepo root** (same cwd as `package.json`), not from `/tmp` inside a container — `node` must resolve `packages/satellite-kit/node_modules/pg`. In orchestrator pods, `cd /app` (image root) only works if the image ships those paths; prefer `kubectl exec` with the repo layout or pass absolute script paths from a mounted checkout.

```bash
cd /path/to/era-365
node scripts/unified-auth/export-auth-user-id-map.mjs \
  --satellite industry_hotel \
  --output /secure/backup/hotel-auth-user-id-map.csv
```

`--database-url` is optional when env is set. Resolution order (first hit wins):

1. Orchestrator staff-migrate container: `STAFF_MIGRATE_SATELLITE_DATABASE_URL_INDUSTRY_CRM`, `..._INDUSTRY_RETAIL`, `..._INDUSTRY_HOTEL_PMS`, `..._INDUSTRY_FNB_POS`, `..._INDUSTRY_CLINIC`
2. Satellite dev/CI names: `HOTEL_PMS_DATABASE_URL`, `FNB_POS_DATABASE_URL`, `CRM_DATABASE_URL`, …
3. Slug aliases: `industry_hotel_pms` → `industry_hotel`; `industry_fnb` → `industry_fnb_pos`

Or from archived psql lines: `node scripts/unified-auth/export-auth-user-id-map.mjs --from-psql-export apply.log --output map.csv`

**Save the CSV (or apply log export lines) before running satellite PK migrate.** There is no orchestrator rebuild fallback after apply; stale rows in satellite DBs alone cannot reconstruct the map when workforce rows only diverged in `user_staff_satellite_imports.label`.

2. **Dry-run orchestrator remap:**

```bash
node scripts/unified-auth/orchestrator-workforce-remap.mjs \
  --satellite-key industry_hotel_pms \
  --orchestrator-database-url "$ORCHESTRATOR_DATABASE_URL" \
  --map-csv /secure/backup/hotel-auth-user-id-map.csv \
  --dry-run
```

3. **Apply orchestrator remap** (same command without `--dry-run`). `--dry-run` prints JSON `wouldUpdate` counts (`assignments`, `bindings`, `labels`) and rolls back. Aborts on an empty map; exits non-zero if any `workforce_assignments` / `workforce_role_bindings` row for that `satellite_key` still matches `old_id` in the map after apply.

After remap, still run an **independent stale-id check** (dry-run union / `remaining_pk_mismatch` on the satellite DB and workforce spot-checks on orchestrator) — the CLI only updates rows present in the CSV map.

**`user_staff_satellite_imports.label`:** third segment is the **satellite user id at credential-import time** (`satellite:<key>:<id>`). It is an idempotency marker for `migrate-staff-credentials-from-satellites.ts`, not a foreign key. The remap loader rewrites the third segment to the new PK when that label is in the map; missing labels do not block workforce remap.

### Verification (per DB)

1. Final `SELECT` in script: `remaining_pk_mismatch` **must be 0**.
2. Dry-run union: all per-column counts **0** for rows still pointing at old PKs.
3. JWT smoke: staff login → `GET /api/auth/me` → `id` equals orchestrator `sub`.
4. Checklist row below: Prod SQL + Verified.

Regenerate column lists from Prisma after schema changes:

```bash
node scripts/unified-auth/generate-migrate-sql.mjs
```

(Does not emit Finance SQL.)

## Migration checklist

| Satellite | DB | Apply script | Dry-run |
|-----------|-----|--------------|---------|
| CRM | `industry_crm` | `migrate-industry_crm-user-ids.sql` | `migrate-industry_crm-user-ids-dryrun.sql` |
| Retail | `industry_retail` | `migrate-industry_retail-user-ids.sql` | `migrate-industry_retail-user-ids-dryrun.sql` |
| Hotel | `industry_hotel` | `migrate-industry_hotel-user-ids.sql` | `migrate-industry_hotel-user-ids-dryrun.sql` |
| F&B | `industry_fnb_pos` | `migrate-industry_fnb_pos-user-ids.sql` | `migrate-industry_fnb_pos-user-ids-dryrun.sql` |
| Wholesale | `industry_wholesale` | `migrate-industry_wholesale-user-ids.sql` | `…-dryrun.sql` |
| Logistics | `industry_logistics` | `migrate-industry_logistics-user-ids.sql` | `…-dryrun.sql` |
| Construction | `industry_construction` | `migrate-industry_construction-user-ids.sql` | `…-dryrun.sql` |
| Auto service | `industry_auto_service` | `migrate-industry_auto_service-user-ids.sql` | `…-dryrun.sql` |
| Bank ops | `industry_banking` | `migrate-industry_banking-ops-user-ids.sql` | `…-dryrun.sql` |
| Clinic | `industry_clinic` | `migrate-industry_clinic-user-ids.sql` | `…-dryrun.sql` (prod done 2026-12-29) |
| Finance | `erafinance` | _separate procedure — not in this repo_ | — |

| Satellite | Prod SQL | Verified |
|-----------|----------|----------|
| Clinic | **2026-12-29** | _ops_ |
| CRM | | |
| Retail | | |
| Hotel | | |
| F&B | | |
| Finance | _pending owner procedure_ | |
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

Hotel: use `"User"` instead of `users`. Bank: `ops_users`.

Credential hash migration: `era-orchestrator/scripts/migrate-staff-credentials-from-satellites.ts` — `docs/runbooks/unified-auth-staff-credential-migration.md`.

**Do not run apply scripts from CI.**