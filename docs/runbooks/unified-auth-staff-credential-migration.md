# Unified auth — staff credential migration (orchestrator SoR)

Backfills orchestrator `users.password_hash`, `users.staff_credential_class`, and `user_staff_login_aliases` from industry satellite staff rows **without changing hash bytes** on first transfer (except new orchestrator accounts created during cutover).

## Commands

```bash
# Control plane (orchestrator) URL
export DATABASE_URL='postgresql://…/control_plane'

# One satellite per run (repeat per industry DB)
export STAFF_MIGRATE_SATELLITE_DATABASE_URL='postgresql://…/era_clinic'
export STAFF_MIGRATE_SATELLITE_KEY='industry_clinic'

cd era-orchestrator
npx tsx scripts/migrate-staff-credentials-from-satellites.ts --dry-run
npx tsx scripts/migrate-staff-credentials-from-satellites.ts --apply
```

**Production deploy:** after all Prisma `migrate deploy` steps, `docker/scripts/migrate-all.sh` runs `docker/scripts/migrate-staff-credentials-all.sh`, which **dry-runs every industry satellite**, then **applies** each. Set `STAFF_MIGRATE_SKIP=1` only on non-cutover maintenance hosts. Set `STAFF_MIGRATE_CONFLICT_RESOLUTION` to override built-in rehearsal resolutions (see below).

If the report shows `passwordConflicts` &gt; 0, `aliasConflicts` &gt; 0, or `aborted: true`, the script exits **code 1** and performs **no writes** (including aliases). Resolve conflicts on a DB copy, then re-run.

## Password conflict resolution (explicit only)

Default: hash mismatch between an existing orchestrator user and satellite row **stops** the run (no writes).

To keep the **orchestrator** password for a specific row (satellite hash ignored; import label still recorded), set:

```bash
export STAFF_MIGRATE_CONFLICT_RESOLUTION='keep-orch-password:satellite:industry_fnb_pos:cmummvsed0005sf6oyrn6kslk,keep-orch-password:orch:74f4397c-21e3-43ad-bb9f-74cc7b0faa6d'
```

Built-in defaults (rehearsal-approved F&amp;B FB_MANAGER) apply when `STAFF_MIGRATE_CONFLICT_RESOLUTION` is unset. Disable with `STAFF_MIGRATE_SKIP_DEFAULT_CONFLICTS=1`.

## Rules

- **Prisma-derived SQL:** `STAFF_MIGRATE_SATELLITE_KEY` resolves `User` **and `Role`** table/column names from that satellite’s `prisma/schema.prisma` (e.g. F&amp;B `users` + `roles`, not `"Role"`).
- **Active staff including SSO:** `sso:no-password` rows are included for **alias + import label** only; orchestrator password is not overwritten.
- **One-time transfer:** import label `satellite:<key>:<satelliteUserId>` in `user_staff_satellite_imports` for **every** migrated account. Re-runs do **not** resurrect revoked passwords or change satellite `passwordHash` rows.
- **Idempotent aliases:** missing login/phone created; **clashes between different users** abort before writes.
- **Inactive staff:** `status != ACTIVE` skipped.
- **`staff_credential_class`:** set from satellite role code via `@era/satellite-kit/auth/staff-credential-class` on first transfer (MANAGER tier not downgraded to STAFF).
- **Link order:** `control_plane_user_id` → `cp_employment_id` (when column exists) → `workforce_assignments` → same-org email → create user + membership (**USER** unless explicit owner map e.g. `BUSINESS_OWNER` / `ORG_OWNER` / `HOTEL_OWNER`).
- **Write-back:** only missing `control_plane_user_id` on `--apply` (never satellite `passwordHash`).
- **Ongoing changes:** satellites call orchestrator S2S `upsert-satellite-staff` / `set-staff-password` (local `password_hash` stays `sso:no-password`). Orchestrator unreachable → explicit error; satellites roll back partial creates.
- **Never overwrite** orchestrator primary after import label exists; hash mismatch → stop and resolve manually (or explicit `keep-orch-password` above).

## Post-apply

1. Force staff re-login once (expected after unified-auth deploy).
2. Spot-check: nurse app (`login` + PIN), lab connector (`era_clinic_session` or legacy `era_session`), hotel admin password change + login, F&amp;B cuid staff login, workforce new hire.
3. Re-run `--dry-run`: one-time-transfer labels prevent PIN resurrection; satellite hashes stay unchanged.

## Integration tests

```bash
source scripts/cloud/era-env.sh build
cd era-orchestrator
node --test scripts/__tests__/staff-migrate-*.spec.mjs
STAFF_MIGRATE_CUTOVER_INTEGRATION=1 node --test scripts/__tests__/staff-migrate-cutover.integration.spec.mjs
```