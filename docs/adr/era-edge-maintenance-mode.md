# ADR: Edge maintenance mode (era-maintenance + Traefik overlay)

**Status:** Accepted (2026-12-29)  
**Context:** Planned deploys and incidents need a controlled 503 at the reverse proxy without rebuilding satellite images or restarting Traefik.

## Decision

1. **Dedicated container `era-maintenance`** serves a static HTML page (AZ/RU/EN via `Accept-Language`) with HTTP 503, `Retry-After: 30`, and meta refresh every 30s. Clients sending `Accept: application/json` (or `/api/*`) receive `{ "code": "MAINTENANCE_MODE", ... }`.
2. **Traefik file provider directory** `traefik/dynamic/` merges `dynamic.yml` (baseline routes) with generated `maintenance-overlay.yml`. Traefik `watch: true` — no process restart when overlay changes.
3. **Scope config** lives in `@era/contracts/maintenance` (global + clinic, hotel, fnb, finance, crm, hr, warehouse, procurement). Orchestrator platform console and `docker/scripts/maintenance.sh` read/write the same JSON state file.
4. **Bypass:** HMAC-signed `era_maint_bypass` cookie (12h, `MAINTENANCE_BYPASS_SECRET`). Higher-priority Traefik routers use `forwardAuth` to `GET /v1/internal/maintenance/forward-auth` before routing to real backends.
5. **Admin lockout guard:** Router `orchestrator-platform` is never covered by `global` scope so platform super-admins can always open `/maintenance` and turn mode off.

## Alternatives considered

- Per-satellite `MAINTENANCE_MODE` env (finance already has this): rejected for ecosystem-wide ops — too many restarts and inconsistent UX.
- Traefik Docker labels: rejected — production uses file provider only (`traefik/traefik.yml`).
- Sticky sessions / IP allowlists: rejected — admins work from PC and phone on varying IPs; signed cookie is portable.

## Consequences

- Droplet must mount `./data/maintenance` and `./traefik/dynamic` into `orchestrator` (rw) and `era-maintenance` (ro).
- New GHCR image `era-maintenance` in `build-images.yml` matrix.
- `PLATFORM_ADMIN` in product language maps to `isSuperAdmin` + `SuperAdminGuard` on `v1/admin/maintenance/*`.