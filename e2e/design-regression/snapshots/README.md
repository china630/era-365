# Design regression golden snapshots

Generate after starting hotel (`:3201`) and clinic (`:3203`) against demo seed:

```bash
npm run bootstrap:local:demo   # if needed
cd packages/satellite-kit && npm run build && cd ../..
# restart hotel + clinic dev servers to pick up Field* changes
npm run test:design-regression:update
```

**Credentials:** login from `PLAYWRIGHT_LOGIN` / `PLAYWRIGHT_CLINIC_LOGIN` (or `ECOSYSTEM_DEMO_LOGIN`). Password only from `PLAYWRIGHT_PASSWORD` / `PLAYWRIGHT_CLINIC_PASSWORD` (or `ECOSYSTEM_DEMO_PASSWORD`) — no source defaults; CI generates per-run values (see `.github/workflows/design-regression.yml`).

**CI:** GitHub Actions `Design regression` runs smoke specs only (login + modal structure). Pixel compare is local — Linux CI fonts/Chrome differ from Windows goldens.

**Platforms:** `{platform}` is `win32` or `linux`. Windows goldens stay under `win32/`. Capture Linux goldens on Ubuntu 24.04 (cloud agent or GitHub `ubuntu-latest`) into `linux/`. Do not delete the other platform's files. Phase 1 cloud has no Docker, so this suite's app servers are not started there.

Hotel/clinic bootstrap in that job must use `ERA_HOTEL_ORGANIZATION_ID` / `ERA_CLINIC_ORGANIZATION_ID` (see `.env.ci.example`). Fail-closed Prisma refuses a hotel seed write of `nafta-sanatorium-org` when tenant context is a bank org.

Expected files (Windows goldens today):

- `hotel/win32/hotel-reservation-create.png`
- `hotel/win32/hotel-reservation-edit.png`
- `hotel/win32/hotel-guest-card.png`
- `clinic/win32/clinic-appointment-create.png`

Commit updated PNGs in the same PR as intentional UI layout changes.
