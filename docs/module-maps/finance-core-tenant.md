# era-finance-core — request tenant contract

**Canon:** [unified-auth-and-sessions.md](../adr/unified-auth-and-sessions.md) §1.1 · [saas-request-tenant-and-vendor-bridges.md](../adr/saas-request-tenant-and-vendor-bridges.md) §7 · `era-finance-core/TZ.md` §16  
**CI:** `.github/workflows/finance-tenant-contract.yml` → `apps/api/src/prisma/tenant-context.contract.spec.ts`  
**Not enrolled:** `scripts/check-nest-request-tenant.mjs` (industry Nest guard; Finance uses the contract test above).

## Runtime storage

| Piece | Path | Role |
|-------|------|------|
| ALS store | `apps/api/src/prisma/tenant-context.ts` | `{ organizationId: string \| null, skipTenantFilter: boolean }` |
| HTTP bind | `apps/api/src/prisma/tenant-context.interceptor.ts` | Guards → interceptor → handler; cold RxJS subscribe inside `tenantContextStorage.run` |
| Prisma filter | `apps/api/src/prisma/prisma-tenant.extension.ts` | Models with scalar `organizationId`; excludes `OrganizationMembership`, `OrganizationInvite` |
| Raw SQL | `apps/api/src/prisma/tenant-prisma-raw.service.ts` | Required `organizationId` argument; SQL must still filter by org |
| Client build | `apps/api/src/prisma/prisma.service.ts` | tenant + soft-delete + PII read fallback extensions |

**Boot:** `main.ts` → `bootFinanceRuntimeConfig` → `onSatelliteBoot({ satelliteKey: "finance_core" })` does **not** set per-request tenant. Production SHARED may still show a process `organizationId` in bind/config; handlers must ignore it for data access.

## Request boundary rules

- Signed-in staff: `organizationId` = `req.auditEngagementEffectiveOrgId ?? user.organizationId ?? null`.
- No staff user: `req.buyerSession?.organizationId ?? null` (trade-credit buyer contour).
- Super-admin bypass: `skipTenantFilter: true` only when `user.isSuperAdmin` **and** path starts with `/api/admin`.
- No context or `organizationId: null` on tenant models → `ForbiddenException("Tenant context required")`.
- `@Public` skips JWT only; it does **not** grant a tenant.
- **Errors:** permission, database, or billing errors end the RxJS subscription; the interceptor does **not** re-invoke the handler without tenant ALS. Finance does not retry failed handlers on `PermissionDeniedError` (satellite-kit retry pattern is out of scope).

Guards run **before** `TenantContextInterceptor` (no Prisma tenant extension context yet):

| Guard | Tenant access |
|-------|----------------|
| `access/dispute-freeze.guard.ts` | `TenantPrismaRawService.$queryRaw(orgId, …)` on `organization_security_states` filtered by the user's `organization_id` — **not** `runWithTenantContextAsync` |
| `auth/guards/voen-integrity.guard.ts` | `runWithTenantContextAsync` then Prisma (lazy `PrismaPromise` starts inside ALS — FIN-TENANT-O1) |
| `common/guards/quota.guard.ts` | `runWithTenantContextAsync` + quota service |

## Entry points (inventory)

| Class | Examples | Tenant source |
|-------|----------|---------------|
| Staff auth (pre-session) | `POST /api/auth/register-user`, `register`, `login`, `sso/exchange`, `refresh`, extension refresh/logout | Handler enters org after auth resolves membership |
| Staff auth (session) | `logout`, `me`, `organizations`, `switch` | JWT / switch target membership |
| Public data | `GET /api/public/invoices/:token`, `…/pdf`, `GET /api/public/verify/:id` | `findInOrganizations` scan per `Organization` row |
| Banking webhook | `POST /api/public/banking/webhook/:secret` | Secret → org; `bank-integration.service` enters context |
| Integrations | `/api/integrations/drakaris/v1` | Client id → org |
| Buyer staff API | `trade-credit-buyer.controller` (BuyerSessionGuard) | Signed buyer session org (separate from staff) |
| No tenant required | `GET /api/health`, `GET /api/fx/cbar/sample`, public translations, platform links | No tenant models |
| S2S `@Public` | `/api/internal/v1/counterparties`, workforce employees/payroll, hotel-day-document, qaime-day-close, network-documents, trade-credit, industry-handoffs clinic catalog, runtime-config, organization/bind | Service token + body/header org → `runWithTenantContextAsync` |
| Background | Bull workers (audit archive **skip**, banking sync, compliance, depreciation, payroll, satellite-event, invoice-pdf, ocr), crons (contracts, audit-chain, trade-credit meter/policy, hotel payment callback, hr reminders, vacation, fx revaluation) | Each job: payload org or iterate `Organization` table (Finance SoR for org list, not orch pool) |

## Callback shape (FIN-TENANT-O1 — fixed PR [#275](https://github.com/china630/era-365/pull/275))

**Rule:** `runWithTenantContextAsync` runs `tenantContextStorage.run(store, async () => await fn())`, so sync `() => this.prisma.…` that returns a lazy `PrismaPromise` still **starts** inside ALS. Prefer `async () => await prisma.…` at new call sites. Regression: `apps/api/test/prisma/tenant-context-async.integration.spec.ts` (**8** Postgres cases). Contract: `tenant-context.contract.spec.ts` (**27**).

**PR13 inventory (was bare lazy-Prisma before #275):** `voen-integrity.guard.ts`, Drakaris aggregate, detached hotel-payment invoice lookups, public signature/invoice scan, trade-credit guard paths — covered by integration regressions; still use explicit org in `void runWithTenantContextAsync` side-effects.

## Open items

| ID | Note |
|----|------|
| FIN-TENANT-O2 | `create`/`upsert` with explicit `organizationId` in data is intentional for onboarding transactions; callers must not use it to escape membership checks at the controller layer. |

## Caches and detached tasks (wave 3 review, no runtime change)

PR13 documentation pass did **not** find Finance module-level caches (in-memory TTL maps keyed only by entity id) on the inventoried tenant paths. **Detached work:** `invoices/invoices.service.ts` fires `void runWithTenantContextAsync` for hotel payment side-effects (~138, ~177); callers must keep passing the correct `organizationId` (Prisma legs now start inside ALS per FIN-TENANT-O1). New caches or background continuations must include `organizationId` in keys or re-enter `runWithTenantContextAsync` per org.