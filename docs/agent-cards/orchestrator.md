# orchestrator agent card
<!-- agent-scope
owns:
  - era-orchestrator/**
shared_read_only:
  - packages/satellite-kit/**
  - packages/era-contracts/**
allow_with_note:
  - docs/module-maps/orchestrator.md
  - docs/acceptance/**
  - docs/coverage/orchestrator.md
  - docs/module-maps/orchestrator/**
-->
## Identity
`era-orchestrator` · web **3000** · API **4000** · DB `era_orchestrator` · control plane (identity, billing, MDM, events).
## Owns
`apps/web`, `apps/api`, `apps/platform-web`, `packages/database`, `packages/mdm-database`, `scripts/`.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/`, `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
Web workspace under `apps/web` (settings include `/settings/team` membership deactivate/restore and `/settings/secrets` for platform admins). Public pSEO: `/{locale}/compare|integrations|use-cases`. Nest API under `apps/api/src` (`/v1/public/pseo`, `/v1/admin/pseo`). Prisma in `packages/database` (`SitePseoPage`) and `packages/mdm-database`. Platform UI `/pseo`. Prisma names: TenantBilling, OrganizationSubscription, SubscriptionInvoice, OrganizationSatelliteChannel, BillingInvoiceItem, EraManagedSecret, AuditChainEpoch, OrganizationMembershipEvent. PII re-encrypt: `scripts/pii-reencrypt.ts`. Audit epoch: `scripts/audit-epoch-open.ts`.
## Contracts
Publishes SSO HMAC and satellite events. MDM person PII stays in `packages/mdm-database`. ADR `docs/adr/workforce-identity-and-hr-provisioning.md`.
## Commands
`npm run db:generate`, `npm run test:api`, `npm run build`. PC: `--maxWorkers=2`. Cloud profile `none` or `build` (`AGENTS.md`).
## Invariants
- No industry ops rows in the orchestrator database.
- PII for persons lives in MDM.
- Satellites never import this app; they call HTTP contracts.
## Pitfalls
- Do not start the API dev server on this PC unless asked.
- JWT and throttle code is server-only.
## Long map
`docs/module-maps/orchestrator.md`: Public / auth; Post-login IA (workspace launcher); Vendor console (`apps/platform-web`, host `platform.era-365.online`, local `:3001`); Shared web components.
Coverage rows: `docs/coverage/orchestrator.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
