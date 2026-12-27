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

- **Idempotent:** re-run safe; only fills empty orchestrator passwords or missing aliases; reports conflicts instead of reassigning another user's alias.
- **Inactive staff:** satellite `status != ACTIVE` skipped; no new access granted.
- **No employment link:** uses `control_plane_user_id`, else `workforce_assignments.satellite_user_id` → `workforce_employments.platform_user_id`, else creates a user with synthetic `@staff.era365.internal` email when no mailbox exists.
- **Administrators without email:** synthetic email preserves login; real email remains optional until an admin sets one in orchestrator settings.

## Post-apply

1. Force staff re-login once (expected after unified-auth deploy).
2. Spot-check: nurse app (`login` + PIN), lab connector Bearer + refresh, hotel reception login, F&B PIN roster.