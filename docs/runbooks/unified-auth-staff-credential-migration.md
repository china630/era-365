# Unified auth — staff credential migration (orchestrator SoR)

Backfills orchestrator `users.password_hash` and `user_staff_login_aliases` from industry satellite `users` rows **without changing hash bytes**.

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

- **Idempotent:** re-run safe; only fills **empty** orchestrator `password_hash`; existing orch credentials are **never overwritten** — mismatches are listed as `passwordConflicts`.
- **Aliases:** missing login/phone aliases are created; an alias already held by another user is reported, not reassigned.
- **Inactive staff:** satellite `status != ACTIVE` skipped; no new access granted.
- **Link order:** `control_plane_user_id` → satellite `cp_employment_id` → `workforce_assignments` (filtered by `STAFF_MIGRATE_SATELLITE_KEY`) → real email match → create synthetic `@staff.era365.internal` user + org membership.
- **Write-back:** when the satellite row had no `control_plane_user_id`, `--apply` sets it to the resolved orchestrator user id.
- **SQL profiles:** Prisma `"User"` (most industry DBs), `users` snake_case (F&B), `"OpsUser"`/`username` (bank).
- **Administrators without email:** synthetic email preserves login; real email remains optional until an admin sets one in orchestrator settings.

## Post-apply

1. Force staff re-login once (expected after unified-auth deploy).
2. Spot-check: nurse app (`login` + PIN), lab connector Bearer + refresh, hotel reception login, F&B PIN roster.