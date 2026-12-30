# Coverage — bank-dbo

Update **this** file when a bank-dbo capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## Request-scoped tenant (follow-up, not PR14)

| ID | Capability | Doc | API | Status | Blocker |
|----|------------|-----|-----|--------|---------|
| BANK-DBO-TENANT-REQ-01 | Nest bridge strict tenant + Postgres two-org CI | [ADR](../adr/saas-request-tenant-and-vendor-bridges.md) | Partial — kit Prisma extension + channel tenant resolver; `check:nest-request-tenant` **report-only** (**43** `handlerMissingStrict`: public auth uses `enterDboTenant` not `runWithDboTenant`; enable `scripts/nest-request-tenant/era-bank-dbo.json` in follow-up PR) | API | Separate PR after bank-core PR14 |

## bank-dbo channel
### Tenant + customer auth
| ID | Capability | Doc | API | OpsUI | SatAdmin | OrgOwner | SuperAdmin | Status | Blocker |
|----|------------|-----|-----|-------|----------|----------|------------|--------|---------|
| BANK-DBO-OTP-01 | DBO customer OTP | [ADR](../adr/bank-dbo-customer-auth.md) | Y `POST /dbo/auth/otp/*` HMAC, 5 attempts, lock, uniform 202/401, prod 503. **2026-12-10** production reads `BANK_DBO_OTP_PEPPER` only from `era_managed_secrets`. A missing row still makes OTP unavailable. Seed generates the pepper when `era-bank-core` has none (`otpPepper()` returns 503 before insert, so an empty pepper writes no `code_hash`; rows expire in 5 minutes). Dev/test still use ConfigService. OpsUI stays Y `/login`. SatAdmin / OrgOwner / SuperAdmin stay — | Y `/login` (code not returned) | — | — | — | STUB | Live SMS needs `BANK_OTP_MODE=live` + provider env. Lab stub is in-memory. SEC-AUTH-01/02. Not SHIPPED |
| BANK-ASAN-01 | DBO ASAN İmza / SİMA adapter | [ADR](../adr/bank-dbo-customer-auth.md) | Y `createAsanSimaAdapter` / `BANK_ASAN_MODE`; single-use identifier+channel binding | Y DBO auth | — | — | — | STUB | Live complete calls the partner and rejects without `verified`+FIN (no stub success). YC-E3. SEC-AUTH-03 |
| BANK-OB-01 | Open Banking consent SCA lab | gap P1-5 | Y consent + `scaChallengeId` | — | — | — | — | API | CAP-DBO-OB PARTIAL; no CBAR gateway; AC-DBO-OPEN 🟡 |
| DBO-TENANT-01 | Per-request customer tenant bind (SHARED cleared process bind) | [ADR](../adr/saas-request-tenant-and-vendor-bridges.md) §2 · [module map](../module-maps/bank-dbo.md) | Y `withDboCustomerHttp` + signed cookie `organizationId` (forgery unit + integration); `enterDboTenant` on auth host bind; engine core header ALS-only on SHARED; S2S `runtime-config` + public `platform-links`; `nest-generated-tenant.spec.ts`; Postgres integration **8**; Playwright lab `scripts/e2e/run-browser-e2e.sh` (DEDICATED+SHARED OTP→accounts); CI `bank-dbo-integration.yml` | — | — | — | — | API | **Actors:** Doc Y · API HEADLESS · OpsUI — · SatAdmin — · OrgOwner — · SuperAdmin —. No cron/workers in satellite. Production SHARED not enabled. Field multi-org UAT open — not SHIPPED |