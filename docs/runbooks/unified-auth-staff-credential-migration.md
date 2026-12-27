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

## Rules

- **Prisma-derived SQL:** `STAFF_MIGRATE_SATELLITE_KEY` resolves column names from that satellite’s `prisma/schema.prisma` `User` model (`organization_id` + `"passwordHash"` on logistics-style DBs; F&B `users.password_hash`; bank `OpsUser.username`).
- **One-time transfer:** label `satellite:<key>:<satelliteUserId>`. Re-runs do **not** re-add revoked alternates; when orchestrator primary changed, **write-back** updates the satellite `passwordHash` to match primary.
- **Idempotent aliases:** missing login/phone created; clashes reported, not stolen.
- **Inactive staff:** `status != ACTIVE` skipped.
- **Link order:** `control_plane_user_id` → `cp_employment_id` (when column exists) → `workforce_assignments` → same-org email → create user + membership (role from satellite `Role.code`).
- **Write-back:** missing `control_plane_user_id` filled on `--apply`.
- **Never overwrite** orchestrator primary on first link except empty/`sso:no-password`; conflicts become alternates once.

## Post-apply

1. Force staff re-login once (expected after unified-auth deploy).
2. Spot-check: nurse app (`login` + PIN), lab connector (`era_clinic_session` or legacy `era_session`), hotel admin password change + login, F&B cuid staff login, workforce new hire.
3. Re-run `--dry-run` after a password reset: report should show write-back / one-time-transfer, not new alternates.