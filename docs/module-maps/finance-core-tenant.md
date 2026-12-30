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

Guards that read tenant data **before** the interceptor (dispute freeze, VÖEN integrity, quota) call `runWithTenantContextAsync` with the user's org themselves.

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

## Open items (documented, not fixed in PR13)

| ID | Note |
|----|------|
| FIN-TENANT-O1 | **Unsafe:** sync callback `() => prisma.model.findFirst(...)` (bare lazy `PrismaPromise`) loses ALS — CI expects `ForbiddenException`. **Safe (S2S style):** `() => this.service.asyncMethod(...)` or `() => loadDept(id)` where an `async` function awaits Prisma inside the returned Promise — proven in contract test. Prefer `async () => await prisma…` for inline Prisma in new code. |
| FIN-TENANT-O2 | `create`/`upsert` with explicit `organizationId` in data is intentional for onboarding transactions; callers must not use it to escape membership checks at the controller layer. |

## Caches / detached work (review notes)

No Finance cache key inspected for PR13 was found to carry `organizationId` without an surrounding `runWithTenantContextAsync` on the code paths named in the wave 3 brief; if a new cache spans orgs, it must include org in the key or run per-org jobs only.