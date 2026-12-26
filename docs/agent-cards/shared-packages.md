# shared-packages agent card
<!-- agent-scope
owns:
  - packages/**
shared_read_only:
  - docs/ECOSYSTEM_LAWS.md
allow_with_note:
  - docs/ECOSYSTEM_LAWS.md
  - docs/acceptance/**
  - docs/coverage/platform.md
  - docs/coverage/shared.md
-->
## Identity
`packages/*` · no listen port · shared libraries built before apps.
## Owns
`satellite-kit`, `era-contracts`, `era-fiscal`, `i18n-common`, `integrations-kit`, `clinic-domain`, `era-storage`, `ai-guardrails`, `ai-agent-memory`.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/`, `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
Public exports in each package `src/index.ts` (or the package entry the build emits). Server-only PII keyring: `@era/satellite-kit/security/pii-keyring` (not the UI barrel).
## Contracts
Apps import these packages. They must not import `era-*` apps.
## Commands
`bash scripts/ci-build-packages.sh` from the repo root. Cloud profile `build` when generate needs a database URL.
## Invariants
- Build order is contracts, clinic-domain, i18n-common, era-storage, era-fiscal, satellite-kit, ai-guardrails, ai-agent-memory, integrations-kit.
- A public API change must update every consumer in the same PR.
## Pitfalls
- Consumers include orchestrator, finance, data-hub, bank-core, and every industry satellite.
- Do not add phone-home or client literals.
## Long map
`docs/ECOSYSTEM_LAWS.md` (laws, not a module map).
Coverage rows: `docs/coverage/platform.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
