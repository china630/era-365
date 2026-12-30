# MDM PersonAccessGrant backfill (kit PR #254)

## Why

Orchestrator MDM creates `PersonAccessGrant` only when `organizationId` is present on `POST /internal/v1/mdm/persons/resolve`. Historical hotel/clinic links often called resolve **without** org. Those persons exist in MDM with `globalPersonId` on the satellite row, but **ops-profile returns `accessDenied: true`** for the owning org.

After kit PR #254, MDM clients pass org from **request ALS**; without grants, demographics stay hidden even when the link is correct.

New resolves send `organizationId` on the resolve body; orchestrator upserts the grant server-side (no duplicate client `access-grant` call).

## Deploy order

1. Deploy orchestrator (unchanged contract).
2. Deploy hotel/clinic image that includes the **baked backfill bundle** (`scripts/ops/mdm-person-access-grant-backfill.cjs` in the container).
3. **Run backfill dry-run** inside the running container (or one-off container with the same env + `DATABASE_URL`).
4. **Run with `--apply`** where `missing_grant > 0`.
5. Roll forward / verify ops-profile for sample guests/patients.

Rebuild bundles before image build (monorepo root):

```bash
node scripts/ops/build-mdm-grant-backfill-bundles.mjs
```

## Production commands (current containers)

Env (managed secrets must be visible to the process — same as the app):

| Variable | Hotel | Clinic |
|----------|-------|--------|
| `DATABASE_URL` | yes | yes |
| `MDM_INTERNAL_SERVICE_TOKEN` | yes | yes |
| `ORCHESTRATOR_URL` or `ERA_ORCHESTRATOR_URL` | yes | yes |
| `SATELLITE_EVENT_SERVICE_TOKEN` | yes (pool registry) | yes |
| `ERA_PUBLIC_BASE_URL` | yes (matches orch endpoint) | recommended |

### Hotel

```bash
# dry-run (exit 1 if any ops-profile error)
docker exec -it <hotel-container> node /app/scripts/ops/mdm-person-access-grant-backfill.cjs

# apply grants
docker exec -it <hotel-container> node /app/scripts/ops/mdm-person-access-grant-backfill.cjs --apply
```

### Clinic

```bash
docker exec -it <clinic-container> node /app/scripts/ops/mdm-person-access-grant-backfill.cjs
docker exec -it <clinic-container> node /app/scripts/ops/mdm-person-access-grant-backfill.cjs --apply
```

One-off (same image, no exec):

```bash
docker run --rm --env-file /path/to/hotel.env <hotel-image> \
  node /app/scripts/ops/mdm-person-access-grant-backfill.cjs
```

Dev / CI (tsx + tenant extension):

```bash
cd era-hotel-pms && npx tsx scripts/ops/backfill-mdm-person-access-grants.ts [--apply]
cd era-clinic && npx tsx scripts/ops/backfill-mdm-person-access-grants.ts [--apply]
```

## Org discovery

- SHARED: orchestrator pool registry **union** distinct `organizationId` from local MDM-linked rows (guests / `PatientRef`) so a missing registry row cannot skip tenants.
- Clinic patient reads in the tsx wrapper use `runWithSatelliteTenant`; the production bundle filters by `organizationId` explicitly (no tenant extension import).

## Dry-run audit

Dry-run uses **GET** `/internal/v1/mdm/persons/:id/ops-profile?organizationId=…` (read-only grant check via `accessDenied`). Each check appends an **`OPS_PROFILE_READ`** row to orchestrator `personAccessLog` — expected for ops; do not use dry-run as a tight loop on huge pools without owner ack.

## Idempotency

- Apply: `POST …/access-grant` upsert per missing row; safe to re-run.
- Exit code **1** when any ops-profile error or apply failure occurred (hotel and clinic).

## Image verification

```bash
bash scripts/ops/verify-mdm-grant-backfill-docker.sh
```

Requires Docker (not available in cloud-agent phase 1 — run on deploy host or CI with Docker).