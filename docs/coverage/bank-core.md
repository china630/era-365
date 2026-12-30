# Coverage — bank-core

Update **this** file when a bank-core capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## Request-scoped tenant (Nest engine)

| ID | Capability | Doc | API | OpsUI | SatAdmin | OrgOwner | SuperAdmin | Status | Blocker |
|----|------------|-----|-----|-------|----------|----------|------------|--------|---------|
| BANK-CORE-TENANT-REQ-01 | Per-request Nest tenant bind + kit Prisma extension (SHARED-ready, no prod SHARED) | [ADR](../adr/saas-request-tenant-and-vendor-bridges.md) · [ADR](../adr/unified-auth-and-sessions.md) §1.1 | Y `BankRequestTenantInterceptor` + `BankOrgConfig`; orch events stamp request ALS (not global bind); CI `bank-core-tenant-integration.yml`; Postgres two-org GL isolation | — | — | — | — | API | **Actors:** Doc Y · API HEADLESS · OpsUI — · SatAdmin — · OrgOwner — · SuperAdmin —. Not `check:nest-request-tenant` (Next satellites only). Field SHARED pool UAT open — not SHIPPED |

## era-bank-core · FX

| ID | Capability | OpsUI | SatAdmin | Status | Blocker |
|----|------------|-------|----------|--------|---------|
| BK-FX-01 | EOD/treasury dated FINAL FX | Y teller | Y | SHIPPED | on-prem snapshot |

---

## Production calendar (reference data)
| ID | Capability | OpsUI | SatAdmin | OrgOwner | Status | Blocker |
|----|------------|-------|----------|----------|--------|---------|
| BK-CAL-01 | Bank EOD skip non-working | Y | Y | — | SHIPPED | on-prem snapshot |
