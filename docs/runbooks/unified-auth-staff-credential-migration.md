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
# Dev
npx tsx scripts/migrate-staff-credentials-from-satellites.ts --dry-run
npx tsx scripts/migrate-staff-credentials-from-satellites.ts --apply

# Production image (offline, no tsx)
node scripts/dist/migrate-staff-credentials-from-satellites.cjs --dry-run
node scripts/dist/migrate-staff-credentials-from-satellites.cjs --apply
```

**Production deploy:** after all Prisma `migrate deploy` steps, `docker/scripts/migrate-all.sh` runs `docker/scripts/migrate-staff-credentials-all.sh`, which executes `node /app/scripts/dist/migrate-staff-credentials-all.cjs` **inside** the orchestrator container. Connection strings come from compose env (`DATABASE_URL`, `STAFF_MIGRATE_SATELLITE_DATABASE_URL_*`) — the droplet host does **not** need `POSTGRES_PASSWORD` exported. Set `STAFF_MIGRATE_SKIP=1` only on non-cutover maintenance hosts.

Bundle + baked satellite Prisma schemas are produced at image build (`npm run build:staff-migrate` in `era-orchestrator/Dockerfile`).

If the report shows `passwordConflicts` &gt; 0, `aliasConflicts` &gt; 0, or `aborted: true`, the script exits **code 1** and performs **no writes** (including aliases). Resolve conflicts on a DB copy, then re-run.

## Password conflict resolution (explicit only)

Default: hash mismatch between an existing orchestrator user and satellite row **stops** the run (no writes).

To keep the **orchestrator** password for one **exact** satellite row (hash ignored; import label still recorded):

```bash
export STAFF_MIGRATE_CONFLICT_RESOLUTION='keep-orch-password:satellite:industry_fnb_pos:cmummvsed0005sf6oyrn6kslk:74f4397c-21e3-43ad-bb9f-74cc7b0faa6d'
```

Built-in default applies only that triple (rehearsal-approved F&amp;B FB_MANAGER). Disable with `STAFF_MIGRATE_SKIP_DEFAULT_CONFLICTS=1`. Broad `keep-orch-password:orch:&lt;uuid&gt;` alone is **not** supported.

## Rules

- **Prisma-derived SQL:** satellite `User` + `Role` shapes come from **baked** `scripts/staff-migrate-baked/schemas.json` in production (no live repo paths).
- **Active staff including SSO:** `sso:no-password` rows are included for **alias + import label** only; orchestrator password is not overwritten.
- **One-time transfer:** import label `satellite:<key>:<satelliteUserId>` is written in `user_staff_satellite_imports` only **after** a row finishes (password/class, aliases, optional `control_plane_user_id` write-back). Interrupted first runs can resume until the label exists.
- **Later deploys:** rows with an import label are **skipped entirely** — orchestrator state is authoritative (passwords, aliases, employment links are not re-applied; manually deleted aliases are **not** recreated).
- **Cross-satellite preflight:** `migrate-staff-credentials-all` scans all **pending** staff (linked or to-be-created, excluding already-imported rows) for duplicate org `LOGIN`/`PHONE` aliases. The **same orchestrator user** may claim the same alias from multiple satellites; **different** users in one org abort before writes.
- **Idempotent aliases:** missing login/phone created; **clashes between different users** abort before writes.
- **Inactive staff:** `status != ACTIVE` skipped.
- **`staff_credential_class`:** set only while the import label for that satellite row is still missing (first cutover).
- **Link order:** `control_plane_user_id` → `cp_employment_id` (when column exists) → `workforce_assignments` → same-org email → create user + membership (**USER** unless explicit owner map).
- **Write-back:** only missing `control_plane_user_id` on `--apply` (never satellite `passwordHash`).

## Post-apply

1. Force staff re-login once (expected after unified-auth deploy).
2. Spot-check: nurse app (`login` + PIN), lab connector, hotel admin password change + login, F&amp;B cuid staff login.
3. Re-run `--dry-run`: one-time-transfer labels prevent PIN resurrection.

## Integration tests

```bash
source scripts/cloud/era-env.sh build
cd era-orchestrator
npm run build:staff-migrate
node --test scripts/__tests__/staff-migrate-*.spec.mjs
STAFF_MIGRATE_CUTOVER_INTEGRATION=1 node --test scripts/__tests__/staff-migrate-cutover.integration.spec.mjs
```