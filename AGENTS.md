# AGENTS.md

Cloud-only (`ERA_CLOUD_AGENT=1`). PC: ignore; follow `.cursor/rules/00-era-core.mdc`.

## Environment
Ubuntu 24.04, Node 22, Go 1.27, Postgres 16, Redis 7, Playwright Chromium; `npm ci` per app. Postgres/Redis auto-start.

`source scripts/cloud/era-env.sh <profile>` before tests: `build` (default DB), `finance`, `clinic`, `none`. Never print/commit secrets. DB: `bash scripts/cloud/era-cloud-db.sh status|start|migrate-finance`. Smoke: `bash scripts/cloud/era-cloud-verify.sh`.

## Commands (scoped package, `--maxWorkers=2`)
| Area | Command |
|---|---|
| Shared packages | `./scripts/ci-build-packages.sh` |
| Orchestrator | `npm run db:generate`, `npm run test:api`, `npm run build` |
| Finance | profile `finance`; migrate deploy + api tests per `ci.yml` |
| Data hub / bank-core | profile `build`; package `npm test -- --ci` |
| Satellites | `prisma generate`, `npm test`, `lint`, `build` (one at a time, 4GB cap) |
| Lab connector (Go) | `go vet ./...`; `go test ./internal/... -p 2` |
| Mocked UI | `VITE_MOCK=1 npm run qa:ui -- --project=<app> --workers=1` |
| Repo gates | `node scripts/era-ship-prepush.mjs --quality-only`, `lint:cursor-rules`, `node --test scripts/__tests__/*.spec.mjs` |

Linux screenshot baselines only here: `UPDATE_BASELINE=1 npm run qa:ui -- --project=<name>`.

## Git (cloud)
Branch `cursor/<satellite>-<topic>`, PR into `dev` unless task says otherwise; never push/merge protected branches or force-push. One satellite per agent unless task spans modules (see card + rule 02). PR body = DoD report (01). Launch template: `docs/agent-cards/README.md`.

## Prisma generate vs commit
`prisma generate` may dirty `**/database/generated/**` / `**/mdm-database/generated/**` (CRLF, wasm). Run for tests; **do not stage** that noise — prepush restores. CI uses committed generated client; do not delete tracked generated output from the repo.

## Never (cloud)
Secrets, docker, droplet pull, prod/customer data in tests, client hard-coding in `src/`.

## Quirks
Cold `next build` ~1–2 min; no Docker in phase 1; `pwsh` optional for verify.