# On-demand UI pixel diffs

Playwright `toHaveScreenshot` for hotel and clinic key screens. This suite does **not** run on pull requests, pushes, or deploys. Ordinary CI (`ci.yml`, `qa-pr.yml`, `ui-geometry.yml`) does not call it.

Bounding-box checks stay in `e2e/ui-geometry/` (`npm run test:ui:geometry`). Docker login smoke stays in `e2e/design-regression/`. This folder reuses that geometry mock of `/api/**` and the synthetic staff cookie. It does not read a catalog `AUTH_JWT_SECRET`; the Playwright config generates a signing key and passes it only to the Next dev process.

## Screens

Viewport 1440×900, `Asia/Baku`, clock fixed at 2026-12-12 09:00, animations off, caret hidden, Liberation Sans forced, scrollbars hidden. `maxDiffPixelRatio` is `0.01`, color `threshold` is `0.2`. Baselines are Linux headless Chromium under `snapshots/<hotel|clinic>/linux/`.

| Project | File | Screen |
|---------|------|--------|
| hotel | `hotel-transfers-book.png` | `/transfers` book dialog, Guest 060 |
| hotel | `hotel-guest-create.png` | Guest create |
| hotel | `hotel-passport-scanner.png` | Guest card passport scanner |
| hotel | `hotel-reservation-create.png` | Room booking |
| hotel | `hotel-rooms.png` | Rooms board filtered to 060 |
| hotel | `hotel-folio.png` | Folio tab |
| hotel | `hotel-room-type.png` | Room type add |
| clinic | `clinic-patient-register.png` | Register patient |
| clinic | `clinic-patient-edit.png` | Edit patient |
| clinic | `clinic-appointment.png` | New appointment, Service 060 |
| clinic | `clinic-lab-order.png` | New analysis, Guest 060 |
| clinic | `clinic-reception.png` | Reception queue |
| clinic | `clinic-cashier.png` | Cashier |
| clinic | `clinic-doctor.png` | Doctor desk |
| clinic | `clinic-lab-board.png` | Lab patient board |

Hotel listens on `127.0.0.1:3211`, clinic on `127.0.0.1:3213` (not the geometry ports 3201/3203). One app starts at a time. `--workers=1`.

## Commands

From the repo root:

```bash
npm run test:ui:pixel
npm run test:ui:pixel:update
```

`test:ui:pixel:update` passes `--update-snapshots` and rewrites the Linux PNGs. Commit those PNGs in the same change as an intentional layout edit.

A single app:

```bash
node e2e/ui-pixel/run.mjs --suite=hotel
node e2e/ui-pixel/run.mjs --suite=clinic --update
```

Missing baselines fail (`updateSnapshots: 'none'`). A green run does not write new PNGs.

## GitHub Actions

Workflow: `.github/workflows/ui-pixel.yml` (`workflow_dispatch` only, plus a weekly compare).

| Input | Values | Effect |
|-------|--------|--------|
| `suite` | `all` (default), `hotel`, `clinic` | Which project runs |
| `update_baselines` | `false` (default) / `true` | `true` rewrites PNGs on the runner and uploads them as artifact `ui-pixel-baselines` |

The workflow does **not** commit or push. That keeps `GITHUB_TOKEN` read-only and avoids a bot commit on `dev`. To keep fresh baselines: download `ui-pixel-baselines`, replace `e2e/ui-pixel/snapshots/`, and open a pull request. The same files are produced by `npm run test:ui:pixel:update` on Ubuntu 24.04.

HTML report and `test-results` (including `expected` / `actual` / `diff` on failure) upload as `ui-pixel-report` on every run (`if: always()`).

### Weekly schedule

Cron `15 3 * * 0` (Sunday 03:15 UTC) runs `suite=all` and compares only. It does not rewrite baselines. One `ubuntu-latest` job: root plus hotel and clinic `npm ci`, Chromium, then the two Next dev servers one after another.

To turn the schedule off, delete the `schedule:` block in `ui-pixel.yml`, or disable the workflow in the Actions tab (that also blocks manual runs until you enable it again). Changing the cron is the way to move the hour. The schedule is not a merge gate.

Playwright browsers are cached at `~/.cache/ms-playwright` with a key from `package-lock.json`.
