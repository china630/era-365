# lab-connector agent card
<!-- agent-scope
owns:
  - apps/era-lab-connector/**
shared_read_only:
  - packages/era-contracts/**
allow_with_note:
  - docs/module-maps/lab-connector.md
  - e2e/mocked/**
  - docs/acceptance/**
  - docs/coverage/lab-connector.md
-->
## Identity
`apps/era-lab-connector` · Vite mock UI **9245** · Go/Wails desktop agent. No Postgres of its own.
## Owns
`frontend/` React, `internal/` Go, `scripts/`.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/` except `.github/workflows/lis-connector-release.yml` (Windows prerelease; tag `lis-connector-v*` and `workflow_dispatch` only — do not add it to PR/push CI), `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
UI `frontend/src`. Go `internal/app`, `internal/core`. Embed needs `frontend/dist/index.html`.
## Contracts
Talks to clinic HTTP and orchestrator `GET /v1/connector/resolve`. ADR `docs/adr/clinic/lab/lis-device-type-and-sample.md`.
## Commands
Frontend: `npm test` and `npx tsc --noEmit` in `frontend`. Go: `go vet ./...` and `go test ./internal/... -p 2 -parallel 2` (needs GTK4 and WebKitGTK). Mocked UI from repo root: `npm run qa:ui -- --project=lab-connector`. Cloud profile `none`.
## Invariants
- Do not commit private keys.
- Screenshot baselines are per platform.
## Pitfalls
- `go vet` needs `pkg-config`, GTK4, and WebKitGTK 6.
- Snapshots live in `e2e/mocked/snapshots/lab-connector/<platform>/`.
## Long map
`docs/module-maps/lab-connector.md`: Shell (0.5.2); Capture / fixtures; Build.
Coverage rows: `docs/coverage/lab-connector.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
