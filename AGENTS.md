# AGENTS.md

Chat language and code language rules live in `.cursor/rules/00-era-core.mdc` (read it first).
This file only adds what is specific to **Cursor cloud agents**. Everything below applies only when
`echo $ERA_CLOUD_AGENT` prints `1` (set in the cloud image). On a developer PC ignore this file.

## Cursor Cloud specific instructions

### Environment
- Ubuntu 24.04, Node 22, Go 1.27, PowerShell 7, Postgres 16, Redis 7, GTK4 + WebKitGTK 6, Playwright Chromium.
  Everything is installed and `npm ci` is done for every app. Postgres and Redis start automatically for each run.
- Load the test environment in every shell that runs tests: `source scripts/cloud/era-env.sh <profile>`
  - `finance` = DATABASE_URL for `erafinance`, REDIS_URL, finance secrets names from `.env.ci.example`, `NODE_ENV=test`, `TZ=UTC`
  - `build` = DATABASE_URL for `build` (data-hub, bank-core, `prisma generate`); default profile
  - `clinic` = DATABASE_URL for `era_clinic_ci`, CONTROL_PLANE_URL (mocked UI e2e)
  - `none` = no database variables
  App secrets (`finance`: JWT/PII/audit keys; `clinic`: SSO/service tokens) are exported only by the profile that needs them. Run orchestrator and satellite jest under `build` or `none`: exporting those keys globally breaks specs that assert "key missing" (e.g. orchestrator `pii-crypto.util.spec.ts`).
  All values are generated inside this VM and are test-only. Never print them, never commit them, never ask for real ones.
- Services: `bash scripts/cloud/era-cloud-db.sh status|start|stop|migrate-finance|reset-finance`.
- Orchestrator internal/S2S routes require configured service tokens in every environment (`SATELLITE_EVENT_SERVICE_TOKEN`, `CONTROL_PLANE_SERVICE_TOKEN`, and/or `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN` per route policy). Unset secrets fail closed (no anonymous internal access). Cloud `era-env.sh` profiles export test values.
  `migrate-finance` applies the repo's existing migrations. Migrations are create-only; never `migrate reset`, `db push`, or edit an applied migration.
- Smoke check of the whole environment: `bash scripts/cloud/era-cloud-verify.sh` (add `--ship` or `--full` for more).

### Running things (mirrors `.github/workflows/ci.yml`; scope to the package you touched)
| Area | Commands (run in the package dir, add `--maxWorkers=2`) |
|---|---|
| Shared packages | `bash scripts/ci-build-packages.sh` after editing anything under `packages/*` |
| Orchestrator | `npm run db:generate`, `npm run test:api`, `npm run build` |
| Finance core | profile `finance`; `npm run db:migrate:deploy`, `npm run lint -w @erafinance/api`, `npm run test -w @erafinance/api -- --testPathPattern=src/ --testPathIgnorePatterns=e2e-spec --ci --forceExit --testTimeout=120000`, `npm run test:integration -w @erafinance/api -- --ci` |
| Data hub, bank-core | profile `build`; `npm run test -w @era/data-hub-api` / `npm test -- --ci` |
| Satellites (`era-hotel-pms`, `era-clinic`, ...) | `npx prisma generate`, `npm test`, `npm run lint` (if configured), `npm run build` (one at a time, `NODE_OPTIONS=--max-old-space-size=4096`) |
| Lab connector (Go) | `cd apps/era-lab-connector && go vet ./... && go test ./internal/... -p 2 -parallel 2`; frontend: `cd frontend && npm test && npx tsc --noEmit` |
| Mocked UI e2e | `VITE_MOCK=1 npm run qa:ui -- --project=lab-connector --workers=1`; clinic project needs `next start` on 3203 with profile `clinic` and `PLAYWRIGHT_SKIP_WEBSERVER=1` |
| Repo gates | `node scripts/era-ship-prepush.mjs --quality-only`, `npm run lint:cursor-rules`, `node --test scripts/__tests__/*.spec.mjs` |

Screenshot baselines are per platform (`snapshots/<app>/linux/`). Generate or refresh Linux baselines only here, never on the PC:
`UPDATE_BASELINE=1 npm run qa:ui -- --project=<name>`, then show the diff in the PR.

### Token economy

1. Read only your satellite's agent card plus the specific ADR or file the task names. Search with `rg` instead of reading a large doc whole. Never read `docs/archive/` unless a person asked.
2. Keep a running change checklist in the PR description. Update the documentation chain once, at the end of the PR, not after every fix. Coverage edits go to `docs/coverage/<satellite>.md`, not the whole matrix.
3. One task = one agent = one branch. Follow-ups go to the same agent. Batch small fixes of one satellite into one PR.
4. Merge `dev` into your branch only on a conflict, when the task depends on code already in `dev`, or when CI or branch protection requires it.
5. Do not re-run full test suites repeatedly. Run targeted tests while iterating, and the full suite of the package you touched once before finishing.
6. Do not paste large command outputs or logs into context. Filter with `rg` or the tail of the failing section.

### Git and delivery (differs from the PC rules)
- Work on a branch `cursor/<satellite>-<topic>`, commit with Conventional Commits using the prefixes in `.cursor/skills/era-git-ship/manifests.yaml`, push the branch, and open a PR **into `dev`** (never `master`).
- Never push to `dev`/`master`, never force-push, never merge, never run `era-ship.ps1 -Publish*`, never touch GitHub settings, workflows' secrets, or deployments. A human reviews and merges.
- One satellite per agent: stay inside the paths on its card (`docs/agent-cards/<id>.md`). Shared code (`packages/*`, `era-orchestrator`) only when the task says so, and say so in the PR.
- At most **four** pinned cloud agents run at the same time. Do not start a fifth. Jest and Go stay at `--maxWorkers=2` / `-p 2` inside one agent; that cap is not the agent count.
- PR description = the report required by `.cursor/rules/01-era-dod.mdc` with real command output; anything not run is `NOT RUN: <reason>`.
- How to start one agent: root `README.md` section "How to launch a pinned agent for a satellite", and the copy-paste message in `docs/agent-cards/README.md`.

### Never (cloud)
- No secrets: do not read or create `.env*`, deploy keys, tokens, droplet/server addresses, prod database URLs, `ENV_FILE`.
- No SSH/scp/rsync, no `scripts/pull-dbs-from-droplet.mjs`, no `docker` (not installed in phase 1), no production data, no customer data in tests or fixtures.
- No client hard-coding (customer names, org ids, emails, phones) in `src/`.

### Known quirks
- `prisma generate` rewrites tracked `generated/client/runtime/*.d.ts` with CRLF on Linux. Prepush restores them; do not commit them.
- Windows-only items are out of scope here: `npm run backup:legal-entities`, `*.bat`, PC-side `.ps1` helpers, the Android apps under `apps/clinic-*`.
- Cold `next build` of one satellite takes 1-2 minutes and ~3-4 GB RAM; run builds one at a time.
- TODO (phase 2): do not install Docker in `.cursor/Dockerfile`. `design-regression` and `ecosystem-smoke` that need `docker compose` stay outside phase 1.
- If `pwsh` is missing or cannot load its modules, quality gates still run with `node scripts/era-ship-prepush.mjs --quality-only`. Cloud agents never run `era-ship.ps1 -Publish*`. `era-cloud-verify.sh` treats `pwsh` as non-fatal (`WARN`).
