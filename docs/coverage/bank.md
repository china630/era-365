# Coverage — bank

Update **this** file when a bank capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## era-clinic (`CLI-*`)
### MDM natural-person identity
| ID | Capability | Doc | API | OpsUI | SatAdmin | OrgOwner | SuperAdmin | Status | Blocker |
|----|------------|-----|-----|-------|----------|----------|------------|--------|---------|
| UNIFIED-AUTH-01 | Unified staff login + `era_bank_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y **`PATCH /api/admin/users`** → `assignOpsOrganizationUserRole` + `assignUserRoleWithStaffCredentialSync` before ops role; promotion/weak password → **400**; **`handleSatelliteStaffLogoutRequest`** (device `jti`); kit BFF logout forwards access+refresh; **#269 PR12:** `withBankOptionalStaffHttp` + `runInSatelliteTenant`; refresh `prismaStaffUserSubOrControlPlane`; `staffLoginFailureJsonBody`; `check:nest-request-tenant` era-bank **enforce** total=0; Postgres integration **10**; platform SoR; Nest + BFF | Y `/login` (`loginId`) + `/sso/callback` + SatAdmin `/admin/access` promote password + policy toast **az/ru/en** | Y role assign | Y launcher SSO | — | API | **Actors:** Doc Y · OpsUI Y SCREEN · SatAdmin Y · OrgOwner Y launcher · SuperAdmin —. PR #231 `f2c7c3eec`; `bank-ops-role-credential.spec.ts`. **PR #243:** OpsUser session transition OR-match; create PK=orch UUID on provision; login **400**. **PR #243 r2:** `ops_users` PK SQL; permission OR subpath. **PR #243 r4:** `"OpsUser"` Prisma-accurate PK SQL regen + CI apply test. DBO customer contour separate. Multi-org UAT open; not SHIPPED. **PR #272:** Redis revocation — BFF refresh + `GET /api/auth/session` **503** no false logged-out; `refresh-permissions` preserves `sid`; **r2** session BFF fail-soft (Finance client in `finance.md`) |
| BANK-TENANT-REQ-01 | Per-request Nest tenant bind (SHARED-ready, no prod SHARED) | [ADR](../adr/unified-auth-and-sessions.md) §1.1 | Y `nest/bridge.ts` strict staff; engine proxies ALS; `requestBankOrgId` verified session only; `era-bank.json` enforce; CI `bank-integration.yml` (global-setup → isolated DB); Postgres integration **10** (two-org proxy/admin isolation, anonymous **401**) | — | — | — | — | API | **Actors:** Doc Y · API HEADLESS · OpsUI — · SatAdmin — · OrgOwner — · SuperAdmin —. Production SHARED **not** enabled; unconfigured health + authenticated `/api/auth/me` preserved; staff without `organizationId` → **401** |
| BANK-MDM-01 | CIF natural + UBO resolve | ADR D4 | Y | Y CIF modal | Y API | — | — | SHIPPED | — |
| BANK-GL-01 | GL trial balance ops `/gl` | TZ | Y | Y `/gl` | — | Y exec | — | API | playbook 🟡 |
| BANK-PAY-APPR-01 | Payment staff approve SoD | TZ | Y | Y queue + list SoD + reject reason | — | — | — | API | PENDING_APPROVAL; live rails STUB |
| BANK-PAY-RAIL-01 | Outbound payment rails AZIPS/XÖHKS/AÖS/SWIFT | TZ | Y per-rail adapters (stub/live gate) | Y payments | — | — | — | STUB | Factory azips/xohks/aos/swift; Live sandbox = YC-E1 |
| BANK-LOAN-RISK-01 | Bureau stub + collateral + IFRS9/NPL | TZ §12 | Y CKR queue/validate/journal lab | Y loans+risk (`/risk/collateral-items` stale) | — | — | — | API | CKR stub journal; live fail-closed; CAP-LN-AKB DECLARED; cert YC-E4 |
| BANK-DEP-ACCR-01 | Deposit EOD interest accrual ACT/day-count + lab WHT | TZ / P1-7 | Y EOD + `wht-registry` + ADIF snapshot | Y deposits/EOD (WHT lab API) | — | — | — | API | WHT→tax payable; ADIF lab-2 via `/deposits/adif-registry-snapshot` |
| BANK-LOAN-REPAY-01 | Loan repay-by-schedule allocate | TZ | Y | Y loans schedule | — | — | — | API | overpay remainingUnallocated |
| BANK-LOAN-ACCR-01 | Loan EOD interest/penalty accrual + grace + prepay + APR | gap P0-4 | Y EOD DUE/OVERDUE + working-day dues + prepay | Y loans modal prepay | Y DBO full schedule + prepay + APR | — | — | API | repayWaterfall params; DataHub working-day bump |
| BANK-INST-01 | InstitutionType BANK/BOKT/LEASING/CREDIT_UNION gates + reg packs | gap P0-2 | Y | Y product activate + CBAR template CatalogField | — | — | — | API | BOKT/LEASING/CU gates; `GET /reports/cbar/templates` pack filter |
| BANK-PRUD-01 | CBAR 6-category prudential classification + provision | gap P0-3 | Y EOM + `/risk/prudential` | Y `/risk/prudential` + loans/portfolio CBAR SCREEN | — | — | — | API | portfolio from last COMPLETED run; ümidsiz WO SoD (human maker≠checker, no system/autoApprove); not SHOW |
| BANK-PRICING-SOD-01 | Exception pricing maker-checker | TZ | Y | Y dep/loan pending queue | — | — | — | API | PENDING_PRICING_APPROVAL |
| BANK-ECL-LAB-01 | ECL STAGE_FLAT/PD_LGD + provision SoD | TZ §12 | Y | Y `/risk/ecl` | — | — | — | API | lifetime PD/SICR/CCF/macro lab; not certified; CAP-LN-ECL DECLARED |
| BANK-AML-CASH-01 | Cash threshold ≥20 000 AZN + FMN filing queue | gap P0-6 | Y T+3 DataHub working days | Y `/aml` + FMN queue | — | — | — | API | FMN schema still DECLARED/stub XSD; sanctions LAB-NOT-LIVE |
| BANK-LEASE-01 | LeaseAsset/Contract IFRS 16 lab | gap P1-1 | Y schedule/buyout/accrue | Y `/leasing` schedule+buyout | Y DBO `/leasing` schedule read | — | — | API | CAP-LN-LEASE PARTIAL; SCREEN; IFRS 16 lab ≠ certified; accrue ACTIVE+day-skip; Nest BFF |
| BANK-MFI-01 | BorrowerGroup / collection sheet / PAR30 | gap P1-2 | Y sheets+collect+PAR30 | Y `/mfi` sheets+PAR30 | — | — | — | API | CAP-LN-MFI PARTIAL; SCREEN; meeting date default `todayBakuYmd` (not UTC); collectSheet COLLECTED iff all repay ok; BFF `mfi`→`LOANS_*` |
| BANK-CAP-01 | RWA/CAR/LCR/NSFR risk capital UI | TZ §12 | Y | Y `/risk/capital` | — | — | — | API | lab; not certified |
| BANK-FLOAT-01 | FLOATING rate + EOD reset | TZ | Y | Y Product Factory + EOD step | — | — | — | API | RateIndexQuote |
| BANK-FEE-01 | Fee tariff assess post | BE roadmap | Y | Y `/fees` | — | — | — | SHIPPED | tariffs/SDB lab |
| BANK-CASH-01 | Vault/till cash movements | BE roadmap | Y | Y `/cash` | — | — | — | SHIPPED | banking_cash |
| BANK-COLL-01 | Collections recovery SoD | BE roadmap | Y | Y `/collections` | — | — | — | SHIPPED | banking_collections |
| BANK-TRADE-01 | Trade LC/BG contingent | BE roadmap | Y | Y `/trade` | — | — | — | SHIPPED | SWIFT stub |
| BANK-SO-01 | Standing orders EOD run | BE roadmap | Y | Y `/payments/extras` | — | — | — | SHIPPED | + DBO SO |
| BANK-ISL-01 | Islamic contract activate | BE roadmap | Y | Y `/islamic` | — | — | — | SHIPPED | DBO read-only |
| BANK-WEALTH-01 | Safekeeping FOP | BE roadmap | Y | Y `/wealth` | — | — | — | SHIPPED | thin custody |
| BANK-AML-RTF-01 | Fraud score lab | BE roadmap | Y | Y `/aml/cases` | — | — | — | API | score engine; cases UI |
| BANK-WEBHOOK-01 | Partner webhook HMAC + durable outbox | gap P2-2 | Y enqueue/drain outbox | — | — | — | — | API | CAP-INT-WEBHOOK PARTIAL; lab tests; not partner SLA |
| BANK-MIS-01 | Thin MIS assemble/export | gap P2-3 | Y `/mis/assemble` JSON\|CSV | — | — | — | — | API | CAP-NFR-MIS PARTIAL; not full BI |
| BANK-ADIF-01 | ADİF depositor registry snapshot | gap P2-5 | Y `GET /deposits/adif-registry-snapshot` lab-2 | — | — | — | — | API | CAP-DEP-ADIF PARTIAL; official file [U] |
| BANK-HOLD-EOD-01 | EOD expire CARD_AUTH holds + recompute available | gap P0-1 sibling | Y EOD | — | — | — | — | HEADLESS | `ledger.recomputeAvailable` after release; ADR D6 cache. **2026-11-26** posting `FOR UPDATE` on accounts and nostro also filters `organization_id` (`posting-money-tx`). No new row. Stays HEADLESS |
| BANK-TR-MM-01 | Money-market place/mature + nostro cache | gap P0-1 sibling | Y treasury MM | Y `/treasury` | — | — | — | API | `placeMoneyMarket`/`mature` via posting `nostroAdjustments`+`sideEffectsInTx` (parity with IB); reverse/approve PENDING nostro metadata still open |

## era-data-hub · FX (reference data)
| ID | Capability | Doc | API | Status | Blocker |
|----|------------|-----|-----|--------|---------|
| BANK-REF-01 | Bank multi-catalog hub + snapshot | — | Y | HEADLESS | on-prem `ref-data-snapshot` + DataHubClient; not a teller screen (owner 2026-08-18) |

## Bank sanctions (external)

| ID | Capability | OpsUI | Status | Blocker |
|----|------------|-------|--------|---------|
| BANK-SANC-01 | Sanction screening seed UI | Y `/aml/screen` | STUB | `sanctions-seed-v2-LAB-NOT-LIVE` (~40 lab names) — not official lists |
| BANK-SANC-LIVE | Daily OFAC/EU/UN ingest via hub | — | BLOCKED | [reference-data-phase2](../adr/reference-data-phase2-catalogs.md) |

---

## Other industry satellites
### Variant A access matrix (industry satellites)
| ID | Capability | OpsUI | SatAdmin | Status | Notes |
|----|------------|-------|----------|--------|-------|
| BNK-RBAC-01 | Bank role×permission matrix + custom roles (Variant A) | OpsUI nav by grant | SatAdmin `/admin/access` | API | UI class SCREEN; AC-BNK-RBAC 🟡; UAT open — not SHIPPED. Entity grid. No new keys. A missing screen grant opens `/access-denied`; the session stays. |
