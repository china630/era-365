# Runbook: edge maintenance mode

## Prerequisites

- Compose stack with `era-maintenance`, Traefik **directory** file provider (`traefik/dynamic/`), and host mounts:
  - `./data/maintenance` → orchestrator (rw) and era-maintenance (ro)
  - `./traefik/dynamic` → orchestrator (rw) and Traefik (ro)
- **Before first maintenance use in production:** set `MAINTENANCE_BYPASS_SECRET` in `.env` (dedicated; no `ERA_SSO_SHARED_SECRET` fallback when `NODE_ENV=production`). Compose allows an empty value so unrelated `docker compose` deploys still work; orchestrator **rejects bypass mint** when the secret is missing in production.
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
4. **Recreate Traefik** (not `docker restart`) so static config and volume mounts apply:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env \
  up -d --force-recreate traefik
```

Use `providers.file.directory: /etc/traefik/dynamic` and mount `./traefik/dynamic`. Ship `maintenance-overlay.yml` **comment-only** when maintenance is off (no `http:` key — Traefik 2.10.7 rejects `http: {}`).
5. **Create dirs + chown** (see above).
6. Set `MAINTENANCE_BYPASS_SECRET` in env / managed secrets; set `MAINTENANCE_BYPASS_COOKIE_DOMAIN=.era-365.online`.
7. `docker compose … up -d era-maintenance` then **recreate orchestrator** (mounts + env).
8. **Verify** checklist below with maintenance **off**, then enable `global` and re-verify.

**Overlay-only** updates do **not** need Traefik recreate (`watch: true`). Do **not** rely on `docker restart era-traefik` for the directory provider cutover — use `--force-recreate` when static config or mounts change.

## UI (platform console)

1. Open `https://platform.era-365.online/maintenance` as platform super-admin.
2. Set AZ/RU/EN message and optional estimated end time.
3. **Save** atomically writes `maintenance-overlay.yml` then `data/maintenance/state.json`.
4. **Issue bypass cookie** sets `era_maint_bypass` for 12h (`Domain=.era-365.online`, HttpOnly, Secure, SameSite=Lax).

`global` does **not** block `platform.era-365.online`.

Invalid or expired bypass on a maintenance host returns **503 maintenance** (not forwardAuth 401).

## CLI

From repo root on the droplet (`/opt/era-ecosystem`):

```bash
chmod +x docker/scripts/maintenance.sh
./docker/scripts/maintenance.sh on global
./docker/scripts/maintenance.sh off clinic hotel
./docker/scripts/maintenance.sh status
./docker/scripts/maintenance.sh render
```

Rendering runs **inside** the orchestrator image (`docker exec era-orchestrator`, or `docker compose run orchestrator` if the container is stopped). No host `yaml` / contracts build required.

Host env: `MAINTENANCE_STATE_PATH` (default `data/maintenance/state.json`).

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

1. Turn maintenance **off** (renderer writes **comment-only** `maintenance-overlay.yml`):

```bash
./docker/scripts/maintenance.sh off global clinic hotel fnb finance crm hr warehouse procurement
```

Or set all scopes `false` in platform UI and **Save**.

2. Confirm `traefik/dynamic/maintenance-overlay.yml` has only generator comments (no `http:` key). Check clinic/platform/www return **200** (watch reload; no Traefik restart).

3. If hosts stay **503** or **404**, **recreate** Traefik (not `docker restart`):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env \
  up -d --force-recreate traefik
```

4. Restore `traefik/dynamic/` from backup if files were corrupted:

```bash
cp -a /opt/backups/traefik-YYYYMMDD/dynamic/* traefik/dynamic/
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env \
  up -d --force-recreate traefik
```

5. **Full revert to pre-maintenance (single dynamic file)** — only if abandoning the directory overlay layout:

   - Merge maintenance routes out of the live config; keep one file `traefik/dynamic/dynamic.yml` on the host.
   - In `traefik/traefik.yml`, set file provider to a single file, e.g. `providers.file.filename: /etc/traefik/dynamic/dynamic.yml` (remove `directory` + `watch` on the folder).
   - In compose, mount **one file** instead of the directory, e.g. `./traefik/dynamic/dynamic.yml:/etc/traefik/dynamic/dynamic.yml:ro` (drop `maintenance-overlay.yml` and the directory bind).
   - Remove `era-maintenance` service and orchestrator maintenance volume mounts if no longer used.
   - `docker compose … up -d --force-recreate traefik orchestrator` and smoke all public hosts.

## Deploy hook

```bash
./docker/scripts/maintenance.sh on global
# migrate / compose up …
./docker/scripts/maintenance.sh off global
```