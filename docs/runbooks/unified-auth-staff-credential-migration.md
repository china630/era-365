# Unified auth — staff credential migration (orchestrator SoR)

Backfills orchestrator `users.password_hash` and `user_staff_login_aliases` from industry satellite staff rows **without changing hash bytes** on first transfer.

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

If the report shows `passwordConflicts` &gt; 0 or `aborted: true`, the script exits **code 1** and performs **no writes** (including aliases). Resolve conflicts on a DB copy, then re-run.

## Rules

- **Prisma-derived SQL:** `STAFF_MIGRATE_SATELLITE_KEY` resolves `User` **and `Role`** table/column names from that satellite’s `prisma/schema.prisma` (e.g. F&B `users` + `roles`, not `"Role"`).
- **One-time transfer:** import label `satellite:<key>:<satelliteUserId>` in `user_staff_satellite_imports` for **every** migrated account (including promote-to-primary from `sso:no-password`). Re-runs do **not** resurrect revoked passwords or change satellite `passwordHash` rows.
- **Idempotent aliases:** missing login/phone created; clashes reported, not stolen.
- **Inactive staff:** `status != ACTIVE` skipped.
- **Link order:** `control_plane_user_id` → `cp_employment_id` (when column exists) → `workforce_assignments` → same-org email → create user + membership (**USER** unless explicit owner map e.g. `BUSINESS_OWNER` / `ORG_OWNER` / `HOTEL_OWNER`).
- **Write-back:** only missing `control_plane_user_id` on `--apply` (never satellite `passwordHash`).
- **Ongoing changes:** satellites call orchestrator S2S `upsert-satellite-staff` / `set-staff-password` (local `password_hash` stays `sso:no-password`). Orchestrator unreachable → explicit error; satellites roll back partial creates.
- **Never overwrite** orchestrator primary after import label exists; hash mismatch → stop and resolve manually.

## Post-apply

1. Force staff re-login once (expected after unified-auth deploy).
2. Spot-check: nurse app (`login` + PIN), lab connector (`era_clinic_session` or legacy `era_session`), hotel admin password change + login, F&B cuid staff login, workforce new hire.
3. Re-run `--dry-run`: one-time-transfer labels prevent PIN resurrection; satellite hashes stay unchanged.