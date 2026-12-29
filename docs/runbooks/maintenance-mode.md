# Runbook: edge maintenance mode

## Prerequisites

- Compose stack with `era-maintenance`, Traefik directory provider, and host mounts:
  - `./data/maintenance` → orchestrator (rw) and era-maintenance (ro)
  - `./traefik/dynamic` → orchestrator (rw) and Traefik (ro)
- `MAINTENANCE_BYPASS_SECRET` in managed secrets (or `ERA_SSO_SHARED_SECRET` only in dev).

## UI (platform console)

1. Open `https://platform.era-365.online/maintenance` as platform super-admin.
2. Set AZ/RU/EN message and optional estimated end time.
3. Toggle scopes; **Save** writes `data/maintenance/state.json` and regenerates `traefik/dynamic/maintenance-overlay.yml`.
4. **Issue bypass cookie** sets `era_maint_bypass` for 12 hours in your browser (any IP).

`global` does **not** block `platform.era-365.online`.

## CLI

From repo root on the droplet (`/opt/era-ecosystem`):

```bash
chmod +x docker/scripts/maintenance.sh
./docker/scripts/maintenance.sh on global          # enable global
./docker/scripts/maintenance.sh off clinic hotel   # disable selected scopes
./docker/scripts/maintenance.sh status
./docker/scripts/maintenance.sh render             # re-apply overlay from state file
```

Env overrides: `MAINTENANCE_STATE_PATH`, `MAINTENANCE_OVERLAY_PATH`.

## Deploy script hook

Before image pull / migration on production, enable maintenance for the deploy scope:

```bash
./docker/scripts/maintenance.sh on global
# ... migrate-all, compose up ...
./docker/scripts/maintenance.sh off global
```

## Verify

- Browser: affected host returns 503 HTML with refresh.
- API: `curl -H 'Accept: application/json' https://clinic.era-365.online/api/health` → `503` and `"code":"MAINTENANCE_MODE"`.
- With bypass cookie: same URL returns normal backend response.

## Rollback

```bash
./docker/scripts/maintenance.sh off global clinic hotel fnb finance crm hr warehouse procurement
```

Or truncate overlay to empty routers via `render` after editing state JSON to all `false`.