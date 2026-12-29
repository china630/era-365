# Runbook: edge maintenance mode

## Prerequisites

- Compose stack with `era-maintenance`, Traefik **directory** file provider (`traefik/dynamic/`), and host mounts:
  - `./data/maintenance` → orchestrator (rw) and era-maintenance (ro)
  - `./traefik/dynamic` → orchestrator (rw) and Traefik (ro)
- Production **required**: `MAINTENANCE_BYPASS_SECRET` (dedicated; no `ERA_SSO_SHARED_SECRET` fallback when `NODE_ENV=production`).
- **recommended**: `MAINTENANCE_BYPASS_COOKIE_DOMAIN=.era-365.online` so bypass works on all satellite hosts.
- Orchestrator runs as **uid 1001**. Host dirs must be writable:

```bash
sudo mkdir -p data/maintenance traefik/dynamic
sudo chown -R 1001:1001 data/maintenance traefik/dynamic
sudo chmod 755 data/maintenance traefik/dynamic
```

If not writable, platform **Save** or CLI returns a clear error mentioning `chown 1001`.

Single source of truth for Traefik routes: `traefik/dynamic/dynamic.yml` (parsed with a YAML loader in `@era/contracts`).

## One-time production deploy (first wave)

1. **Backup** `traefik/` on the droplet.
2. **Build/push** GHCR image `era-maintenance` (CI matrix or `build-images.yml`).
3. **Pull** images; ensure compose includes `era-maintenance`, orchestrator env/volumes from `docker-compose.prod.yml`.
4. **Recreate Traefik** once so static config uses `providers.file.directory: /etc/traefik/dynamic` and mount `./traefik/dynamic` (not only a single `dynamic.yml` file).
5. **Create dirs + chown** (see above).
6. Set `MAINTENANCE_BYPASS_SECRET` in env / managed secrets; set `MAINTENANCE_BYPASS_COOKIE_DOMAIN=.era-365.online`.
7. `docker compose … up -d era-maintenance` then **recreate orchestrator** (mounts + env).
8. **Verify** checklist below with maintenance **off**, then enable `global` and re-verify.

`deploy-droplet.sh` may still `docker restart era-traefik` after deploy for legacy inode remounts. **Overlay-only** updates do **not** need Traefik restart (`watch: true`).

## UI (platform console)

1. Open `https://platform.era-365.online/maintenance` as platform super-admin.
2. Set AZ/RU/EN message and optional estimated end time.
3. **Save** atomically writes `maintenance-overlay.yml` then `data/maintenance/state.json`.
4. **Issue bypass cookie** sets `era_maint_bypass` for 12h (`Domain=.era-365.online`, HttpOnly, Secure, SameSite=Lax).

`global` does **not** block `platform.era-365.online`.

Invalid or expired bypass on a maintenance host returns **503 maintenance** (not forwardAuth 401).

## CLI

From repo root on the droplet (`/opt/era-ecosystem`), after `packages/era-contracts` is built on the host **or** via orchestrator container:

```bash
chmod +x docker/scripts/maintenance.sh
./docker/scripts/maintenance.sh on global
./docker/scripts/maintenance.sh off clinic hotel
./docker/scripts/maintenance.sh status
./docker/scripts/maintenance.sh render
```

Uses `node scripts/maintenance/*.mjs` (no `npx tsx`). If `era-orchestrator` is running, the script `docker exec`s into it.

Env: `MAINTENANCE_STATE_PATH`, `MAINTENANCE_OVERLAY_PATH`, `MAINTENANCE_TRAEFIK_DYNAMIC_PATH`.

## Verify (per host)

With **global** on (except platform console):

| Check | Command / action |
|-------|------------------|
| HTML 503 | Browser on `https://clinic.era-365.online` — maintenance page, refresh ~30s |
| JSON 503 | `curl -sS -H 'Accept: application/json' https://clinic.era-365.online/api/health` → `"code":"MAINTENANCE_MODE"` |
| Tenant subdomain | Same for `https://<6digits>.clinic.era-365.online` (if provisioned) |
| hotel-pms, fnb-pos, crm | Repeat Accept JSON/HTML |
| Platform console | `https://platform.era-365.online/maintenance` still loads |
| Bypass | Issue cookie on platform; revisit clinic host → normal backend (not 503) |
| Forged bypass | Cookie `era_maint_bypass=garbage` → 503 maintenance, not 401 |

## Rollback

```bash
./docker/scripts/maintenance.sh off global clinic hotel fnb finance crm hr warehouse procurement
```

Or set all scopes `false` in UI and Save.

## Deploy hook

```bash
./docker/scripts/maintenance.sh on global
# migrate / compose up …
./docker/scripts/maintenance.sh off global
```