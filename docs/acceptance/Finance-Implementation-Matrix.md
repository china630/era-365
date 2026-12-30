# Finance — Implementation Matrix (AC / Scaffold BE)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.2  
**Not readiness:** for sell/show/UI use [`Finance-Product-Readiness-Matrix.md`](./Finance-Product-Readiness-Matrix.md)  
**Coverage facts:** [`COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md)

**Legend:** Scaffold ✅ / 🟡 / `[ ]` · Pilot-ready `[x]` / `[ ]` / ⏸  
**Scaffold ✅** only with PRD wording + negative path + no Critical residual + not field-intent.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #272 round 3 `5f5847832`):** (1) COVERAGE `finance.md` UNIFIED-AUTH-01 + `shared.md` PLATFORM **r3** actor rows; merge union `FIN-TENANT-01`; index `docs/COVERAGE_MATRIX.md`. (2) **AC-FIN-AUTH-UNIFIED** **🟡** — not Scaffold ✅ (field browser matrix open). (3) Finance PRM rollup **unchanged** (worst Demo ❌). (4) **no** gate/sell/`finance.yaml`. (5) `check:acceptance` + `:strict` PASS. (6) `era-readiness-matrix` N/A. Negatives: `fin-api-session-unavailable`, `api-client-503-recovery`, browser unavailable spec.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR [#275](https://github.com/china630/era-365/pull/275) FIN-TENANT-O1):** (1) COVERAGE `FIN-TENANT-O1` actor/API row; (2) no new AC row — **not** Scaffold ✅ (Postgres regression only; no PRD AC sentence); existing Scaffold ✅ ACs unchanged; (3) PRM Gate ✅ · BE ✅ · UI 🟡 · Demo ❌ · Pilot `[ ]` · rollup **unchanged** · Sell/`finance.yaml` **unchanged**; (4) Sprint-Index note; (5) `check:acceptance` + `:strict`; (6) `era-readiness-matrix` N/A.

**Closeout (2026-12-30 FIN-TENANT-O1 lazy Prisma ALS):** `runWithTenantContextAsync` awaits inside `tenantContextStorage.run`; `findInOrganizations` awaits finder per org. Negatives: Postgres `tenant-context-async.integration.spec.ts` (**8**): sync `PrismaPromise` without outer ALS; `VoenIntegrityGuard`; public invoice + signature verify; org isolation. COVERAGE `FIN-TENANT-O1` = API. No Scaffold ✅ flip. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #272 round 2 `1a52e5036`):** (1) COVERAGE `finance.md` / `shared.md` **r2** actor notes (client **503**, extension logout ADR); index `docs/COVERAGE_MATRIX.md`. (2) **AC-FIN-AUTH-UNIFIED** **🟡** — not Scaffold ✅ (field browser matrix open). (3) Finance PRM rollup **unchanged**. (4) **no** gate/sell/`finance.yaml`. (5) `check:acceptance` + `:strict` PASS. (6) `era-readiness-matrix` N/A.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #272 round 1 `783b2b79b`):** (1) COVERAGE `finance.md` `UNIFIED-AUTH-01` + `shared.md` `PLATFORM-AUTH-UNIFIED`; index `docs/COVERAGE_MATRIX.md`. (2) **AC-FIN-AUTH-UNIFIED** **🟡** — not Scaffold ✅ (field multi-org + extension UAT; full E2E matrix open). (3) Finance PRM rollup **unchanged** (worst **🟡**). (4) **no** gate/sell/`finance.yaml`. (5) `check:acceptance` + `:strict` PASS. (6) `era-readiness-matrix` N/A.

**Closeout (2026-12-30 Finance PR13 [#270](https://github.com/china630/era-365/pull/270) `6a92daa2a` post-merge master):** Same tenant contract scope as review closeout (map, `finance.mdc`, contract **27**, FIN-TENANT-O1 doc). Merged `origin/master` @`c9f1b9d79` — changelog union only; no finance capability/sell delta. **AC-FIN-AUTH-UNIFIED stays 🟡** → not Scaffold ✅. Gate/Pilot/`finance.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 `f2c7c3eec`):** `/login` uses `auth.organizationIdLabel` only — **`npm run i18n:audit`** PASS (fixes CI monorepo build). **AC-FIN-AUTH-UNIFIED** **🟡** unchanged. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-29 PR #243 r2 — Finance PK SQL doc):** ~~removed~~ was broken (FK order, audit chain, JSON) — **withdrawn in r3**.

**Closeout (2026-12-29 PR #243 r3 — Finance SQL removed):** Dropped `migrate-finance-user-ids.sql` / dry-run from PR; `scripts/unified-auth/README.md` — *Finance: separate procedure, see audit chain* (owner decision pending). Industry scripts unchanged. **AC-FIN-AUTH-UNIFIED** **🟡** unchanged. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 pass 2 `515efc4c5`):** `auth.loginId` **az/ru/en** (`@erafinance/i18n` generated); orch alternate credential verify path unchanged on Finance BE. **AC-FIN-AUTH-UNIFIED** **🟡**. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 staff login/PIN restore):** Web BFF **`identifier`** + `StaffLoginForm` `loginId`; orch identifier/aliases on verify path. **AC-FIN-AUTH-UNIFIED** stays **🟡** (no field UAT). Orch CI **`183544801`**: scrypt verify packaging only — Finance AC row unchanged. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-26 unified staff auth PR3 audit):** Safe migration `users.session_version` only; Next BFF `POST /api/auth/sso/exchange` (no tokens in JSON); Nest `stripStaffTokensFromLoginBody`; orch `mint-staff-cp-session` for launcher `/cp`; refresh enforces `sessionVersion`; CP proxy 401 → CP cookie refresh. **AC-FIN-AUTH-UNIFIED** 🟡 **out of W6 BE rollup** (negatives expanded: expired access → refresh; stale refresh `sessionVersion`; upstream Set-Cookie parse — `fin-bff-session.spec.ts` 6 tests; `auth-staff-login.spec.ts` 3 tests). No Scaffold ✅. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-26 unified staff auth PR3):** Finance `era_finance_session` + web BFF; Orchestrator verify-credentials login; cp-handoff / `erafinance_access_token` retired; buyer portal unchanged.

**Closeout (2026-12-10 page column):** No new Scaffold ✅. `/admin/links` drops its second max-width inset and uses the shared page column. There is no PRD AC sentence for that chrome. Does not reopen any Finance Scaffold ✅. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 encrypted store):** No new Scaffold ✅. In production `AUDIT_HASH_SECRET`, `PAYROLL_EXPORT_SIGN_SECRET`, `PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, and `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN` are read only from `era_managed_secrets` (CP-SECRETS-01). Env is not a production fallback. AC-FIN-AUD stays 🟡. AC-FIN-HR and AC-FIN-CFG stay Scaffold ✅ and are not reopened. No new finance screen. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 audit and payroll secrets):** No new Scaffold ✅. Production requires `AUDIT_HASH_SECRET` and `PAYROLL_EXPORT_SIGN_SECRET` and does not use a public default. AC-FIN-AUD stays 🟡 (AuthZ residual still open — requiring the hash key is not the missing negative path). AC-FIN-HR and AC-FIN-CFG stay Scaffold ✅ and are not reopened. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-06 hotel-payment cron tenant):** Crons list organizations and enter each one with the filter on. Enqueue sets that org before the outbox write. Network-document emit uses the issuer context, then the recipient context for auto-post. Negative: `hotel-payment-callback.service.spec.ts` (missing context or `skipTenantFilter` fails the test). AC-FIN-ARAP stays Scaffold ✅ — HEADLESS deepen only. Does **not** reopen Scaffold. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-01 Finance i18n runtime+packaging):** AZ-first lazy RU/EN; generated az/ru/en; `i18n:parity` in build. Prior same-day: leaf parity + AZ leftovers + hardcode→`t()`. Does **not** reopen any Finance Scaffold ✅ / 🟡. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-29 first-org SSO):** `provisionFromControlPlane` always uses/provisions `claims.organizationId` (unit: `provision-from-control-plane.spec.ts`). No oldest-org fallback. Does **not** reopen any Finance Scaffold ✅. Gate/Pilot/`finance.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-20 commercial budget second-pass):** CP toggle `mgmt_budget_pro` + Sidebar/i18n + `hardGate` `@IsBoolean`. AC-FIN-BUDGET-COMM stays 🟡 **out of W6 BE rollup**. No Scaffold ✅. Gate/Pilot/`finance.yaml` untouched.

**Closeout (2026-11-20 commercial budget MVP):** AC-FIN-BUDGET-COMM 🟡 **out of W6 BE rollup** (`mgmt_budget_pro`; MANAGEMENT mode; reserve; `/gov-budget` UI). No Scaffold ✅. Gate/Pilot/`finance.yaml` untouched.

**Closeout (2026-11-20 commercial budget debt):** AC-FIN-BUDGET-COMM 🟡 **out of W6 BE rollup** (ADR + OPEN-TASKS FIN-BUDGET-COMM-01; COVERAGE Doc only). No Scaffold ✅. Gate/Pilot/`finance.yaml` untouched.

**Closeout (2026-11-20 estimate SOV seed second-pass):** orch `isSatelliteEvent` gate fixed so estimate/change-request reach Finance; SOV supersede `deleteMany`. AC-FIN-CON stays 🟡 out of BE rollup. No Scaffold ✅. Gate/Pilot/`finance.yaml` untouched.

**Closeout (2026-11-20 estimate SOV seed):** `seedSovFromEstimatePackage` + decision unit `estimate-sov-seed.spec.ts`. AC-FIN-CON stays 🟡 out of BE rollup. No Scaffold ✅. Gate/Pilot/`finance.yaml` untouched.

**BE deepen (2026-08-17):** Green Scaffold BE Wave 6 — `__tests__/fin-*-negative.spec.ts` (GL/ARAP/INV/EVT/CFG/HR/TAX/FA).

**Org payment methods SoR moved (2026-11-05):** `PUT …/organization/tenders` returns 410; tender catalog lives on orch (CP-PAY-METHODS-01). Finance only reads payment method codes on money documents. Does **not** reopen any Finance Scaffold ✅; Pilot unchanged.

**Civil date labels (2026-10-30, controls 2026-10-31):** Document, due, payroll, asset, customs, banking, and audit dates on ops screens render `дд.мм.гггг` via `bakuDateDisplay`. Native date fields now use the finance calendar with a `дд.мм.гггг` button; the home revenue axis is `дд.мм`. Values stay `YYYY-MM-DD`. Closed periods stay selectable on those fields. No Scaffold ✅ / Pilot change.

---

## AC rollup

| AC ID | Intent (PRD) | Scaffold | Pilot-ready | Proof | Notes / COVERAGE |
|-------|--------------|----------|-------------|-------|------------------|
| AC-FIN-GL | GL / NAS / journal posting | ✅ | [ ] | `__tests__/fin-gl-negative.spec.ts` | Negative: unbalanced journal; closed period; lockedPeriodUntil; **manual voucher**: short reason; USER denied; foreign counterparty; **AR template without CP**. Catalog: Q-01 commercial kassa **221** / bank **223** (not NAS-GOV 101); `PostingRole` maps per kind |
| AC-FIN-ARAP | AR/AP invoices + payment/netting | ✅ | [ ] | `__tests__/fin-arap-negative.spec.ts` | Negative: foreign counterparty netting; over-max net; overpay refuse; **credit-adjustment**: amount > remaining; PAID/CANCELLED; short reason; **REVENUE VAT 601/545/211**; EXPENSE no 545. **2026-10-27:** hotel `sourceFolioId` allocate + bank match → `HotelPaymentCallbackOutbox` / peer URL (HOT-CL-07) — does not reopen Scaffold; Pilot open. **2026-12-01:** hotel payment callback crons used `skipTenantFilter` for the scan. **2026-12-06:** that scan is per organization with the filter on (`hotel-payment-callback.service.spec.ts`). HEADLESS deepen; does not reopen Scaffold |
| AC-FIN-INV | Inventory + stock/GL atomicity | ✅ | [ ] | `__tests__/fin-inv-negative.spec.ts` | Negative: stock+GL rollback when journal fails inside `$transaction` |
| AC-FIN-HR | HR payroll depth + MDM person read-through | ✅ | [ ] | `__tests__/fin-hr-negative.spec.ts`; `emas-wave7.spec.ts`; `payroll-minute-premiums.spec.ts` | Negative: USER denied payroll finance (OWNER/ACCOUNTANT only). UI depth still 🟡 in Readiness. **Step 5:** Employee name SoR = MDM parts. **Evrostar wave 7:** `emasMode` + PENDING_MANUAL queue (`FIN-EMAS-01` = STUB) — [evrostar-wave-7.md](../runbooks/evrostar-wave-7.md). **Wave 11:** CP minute buckets → premiums (`FIN-HR-MIN-01` = API) — [evrostar-wave-11.md](../runbooks/evrostar-wave-11.md). **P1:** TRANSFER enqueue + Excel→queue markSubmitted + terminate CTA→CP — Demo/Pilot unchanged |
| AC-FIN-TAX | Tax / Goskomstat statforms | ✅ | [ ] | `__tests__/fin-tax-negative.spec.ts` | Negative: invalid VÖEN length on taxpayer lookup |
| AC-FIN-TAX-SCHEME | Dated scheme + simplified-tax watcher | 🟡 | [ ] | `simplified-tax-watch.spec.ts` | Negative: pre-2026 card is not 6%; cash/bank are not ×0.5; unmarked card is neither; e-qaimə share over 30% marks prices and posts nothing. **Out of W6 BE rollup.** COVERAGE FIN-TAX-SCHEME-01 = API, not SHIPPED. Does **not** extend AC-FIN-TAX. |
| AC-FIN-EQAIME-DAY | Night audit stays open without an e-qaimə number | 🟡 | [ ] | `qaime-day-close.spec.ts`; hotel `qaime-day-close-gate.spec.ts` | Negative: rule off does not block; registered invoice without a number blocks; a blank number blocks; population invoice does not; a manual number does not block and is not sent again; link does not submit and S2S off stays 503. Check-day stops with the same rule. **Out of W6 BE rollup.** COVERAGE FIN-EQAIME-DAY-01 = API, not SHIPPED. Does **not** extend AC-FIN-TAX or repaint FIN-EQAIME-01. |
| AC-FIN-FACT-QUEUE | Month close stays open while money has no meaning | 🟡 | [ ] | `fact-queue.spec.ts` | Negative: unmatched bank blocks close; a chosen meaning does not; posted cash without a meaning blocks; a cash order already tied to a payment does not; a manual journal does not clear the row; an open-month posting is still allowed; a founder is not a supplier and a supplier is not a loan until confirmed. The period-lock date uses the same refusal. **Out of W6 BE rollup.** COVERAGE FIN-FACT-QUEUE-01 = API, not SHIPPED. Does **not** extend AC-FIN-GL. |
| AC-FIN-PROVISIONAL-VAT | Provisional 18% and a filed-period amendment | 🟡 | [ ] | `provisional-vat.spec.ts` | Negative: no document posts the whole purchase to expense, not inventory or input VAT; a linked document moves goods to inventory and the tax against output VAT with no cash; the invoice rate list is the scheme percent only and a line sent as exempt is refused; the recalc reads the scheme and the saved export amount; an equal amount stays unchanged; `GENERATED` is recalculated in place; `CONFIRMED_BY_TAX` keeps the old amount and drafts the difference; a non-retroactive higher tax does not raise the filed figure; `closePeriod` and the period-lock date refuse until the draft is marked sent. **Out of W6 BE rollup.** COVERAGE FIN-PROVISIONAL-VAT-01 = API, not SHIPPED. Specs not executed. Does **not** extend AC-FIN-TAX. |
| AC-FIN-FA | Fixed + intangible assets | ✅ | [ ] | `__tests__/fin-fa-negative.spec.ts` | Negative: dispose refuses already DISPOSED asset; **DONATION** acquire without note ≥10 |
| AC-FIN-EVT | Satellite event ingress → accounting dispatch | ✅ | [ ] | `__tests__/fin-evt-negative.spec.ts` | Negative: InternalServiceTokenGuard 401 without/wrong Bearer; fail-closed in production |
| AC-FIN-AUTH-UNIFIED | Unified staff session `era_finance_session` (Orchestrator password SoR, UUID `sub`, httpOnly BFF) | 🟡 | [ ] | `auth-staff-login.spec.ts`; `fetch-finance-bff-session.spec.ts` (**3**); `fin-api-session-unavailable.spec.ts`; `api-client-503-recovery.spec.ts` (**r3**); `fin-bff-session.spec.ts` (jose ESM open); `e2e/unified-auth/finance-session.spec.mjs`; `finance-session-unavailable-browser.spec.mjs`; kit `staff-session-revocation` + Redis IT; `staff-session-revocation-e2e-round2.spec.mjs` | **Out of W6 BE rollup.** PR #272: Redis revocation; **r2** ADR §3.2.1 extension logout; BFF **503** no cookie clear; **r3** `unavailable` recovery — no API retry→logout when refresh transport/cached user. Negatives: omit tokens; stale `sessionVersion`; revocation replay. Field live Redis-down UAT open. **No** Scaffold ✅. COVERAGE UNIFIED-AUTH-01 = API. `/buyer` stays `era_buyer_session`. |
| AC-FIN-CFG | Desired-state SSO / service tokens from orchestrator (no compose folklore) | ✅ | [ ] | `__tests__/fin-cfg-negative.spec.ts` | Negative: runtime-config without Bearer → 401; short `ssoSharedSecret` rejected by DTO. **2026-11-26:** `placementFreeze` is on the DTO in `dev` `f51cf7c`. The droplet image still rejects it until that SHA is deployed. The 401 and short-SSO negatives still hold. Does not reopen Scaffold ✅. Pilot stays [ ] |
| AC-FIN-GAAP | Multi-GAAP NAS→IFRS + AccountingBook Waves A–C engineering slice + Wave D ops freeze/delta eng | 🟡 | [ ] | integrity + per-book + CF specs; multi-target mirror and Audit Hub specs; `accounting-book.spec.ts`; `compare-books.spec.ts`; `wave5-ops-mgmt.spec.ts`; `wave5-mgmt-delta.spec.ts`; UAT-SMOKE FIN-GAAP/FIN-BOOK | PARTIAL until UAT. Wave **D** eng in Wave 5 (ops freeze + MgmtLaborDelta) — COVERAGE FIN-BOOK-MGMT-01 = API not SHIPPED. Multi-target PUBLISHED-set fan-out, per-book idempotency/outcomes, and default-ops vs ACTIVE non-ops Audit Hub presence/debit parity are covered; remaining report/close edges and Lab RT remain. [ADR AccountingBook](../adr/finance-accounting-book.md) + [evrostar-wave-5.md](../runbooks/evrostar-wave-5.md). |
| AC-FIN-TCC | Trade credit lock + policy + Phase 2–3 eng | 🟡 | [ ] | `trade-credit.service.spec.ts`; classifier/limit/policy/leak/phase2 specs; wholesale `ws-credit-negative.spec.ts`; orch `buyer-portal-negative.spec.ts` | Phase 0–3 eng (incl. WC suggested limit). Negatives: SKU 402; no policyGroup/suggestedLimit/proposedKind buyer/wholesale; pin D; enrich optional D; factor SKU gate; WC never auto-apply. COVERAGE FIN-TCC-01..05 API. **Not** Scaffold ✅ until Lab RT. ADR finance-trade-credit-control + finance-trade-credit-factor-lead |
| AC-FIN-EXT | Invoice extra fields (SaaS core, not СКД) | 🟡 | [ ] | `test/extra-fields/extra-fields.service.spec.ts`; kit `extra-attributes.test.ts` | W1: registry + JSONB on Invoice; unknown key 400; not GL. **Out of W6 BE rollup.** ADR extensibility-forms-print-reports |
| AC-FIN-VIEW | Invoice register saved views (SaaS core, not СКД) | 🟡 | [ ] | `test/saved-list-views/saved-list-views.service.spec.ts`; kit `saved-list-view.test.ts` | W2: whitelist columns/filters/sort; no JSONB extra filters; not SQL. ADR extensibility-forms-print-reports |
| AC-FIN-PRINT | Commercial invoice print snapshot (SaaS core, not fiscal) | 🟡 | [ ] | `test/invoices/invoice-print-snapshot.spec.ts`; kit `print-snapshot.test.ts` | W3: flat placeholders + one lines loop; vendor HTML; not KO-1/e-qaimə. ADR extensibility-forms-print-reports |
| AC-FIN-RBAC | Finance consumes CP JWT grants (`api:*` / `admin:*` / `screen:*`) | 🟡 | [ ] | UAT-SMOKE § FIN-RBAC-01; ADR finance-domain-permissions-and-rbac; `rbac-bridge-sprint.spec.ts` (auditor belt) | **Out of BE rollup.** Door = `PermissionsGuard` keys (Post/Approve = `api:ledger.post`). No Finance matrix UI. SCREEN until field UAT — not SHOW/GA. Do **not** flip AC-FIN-GL. |
| AC-FIN-REF | Org Excel copy of FX, banks, calendar, HS | 🟡 | [ ] | `reference-manual.controller.ts`; COVERAGE FC-REF-01 | **Out of W6 BE rollup.** Uploads require `admin:org.settings`. No negative spec for a bad workbook. Reads cover FX spot/range/convert and calendar day/range/business days. Home FX uses hub `fallback=previous` (Excel workbook: same previous day only when that flag is set). Does not write the hub. SCREEN until UAT. Do **not** flip AC-FIN-GL or the finance BE ✅ rollup. |
| AC-FIN-DAY | Hotel day document v2: article VAT, leaf post, `601.*` rollup, uncosted qty | 🟡 | [ ] | ADR hotel-revenue-code-resolution; [ADR finance-satellite-sku-park](../adr/finance-satellite-sku-park.md); HOT-REV-01; Jest `satellite-sku-mapping.service.spec.ts` | **Out of W6 BE rollup.** No negative spec (group account, zero average, house-use qty). Reports already on screen. Does **not** flip AC-FIN-GL, AC-FIN-EVT, or the finance BE ✅ rollup. **2026-12-23:** unknown qty SKU is parked (`satellite_qty_line_parks`); day document posts money + known qty; map at `/inventory/satellite-sku-mapping`. Hard reject only for true GL/warehouse errors. Clinic DIRECT consumables use the same park queue (not warn+skip). Still 🟡 — no UAT-SMOKE UI negative for mapping screen. |
| AC-FIN-AUD | Mutation audit Layer A align to ecosystem standard (deny-list naming / shared redaction) | 🟡 | [ ] | Finance TZ §9 / §11.1; `AuditMutationInterceptor`; FIN-AUD-01; `/admin/audit` + OWNER `/admin/security-audit`; `mutation-audit-exempt.spec.ts` + `data-masking.service.spec.ts`; `admin-security-audit.controller.spec.ts` (OWNER door) | **Out of W6 BE rollup.** Live Finance belt COVERAGE **SHIPPED** (FIN-AUD-01). Wave C kit-align + Wave D journal UI on `/admin/audit` and OWNER `/admin/security-audit` (`CatalogField`/`EraListFilterBar`/kit `DatePicker`) 2026-10-29. Residual = fuller AuthZ negatives for Scaffold ✅ (Evidence bar). Does not darken BE ✅ or reopen AC-FIN-GL. ADR era-mutation-audit-standard. |
| AC-FIN-MIG | Migration machine: templates, draft staging, validate + assemble, workforce pull | ✅ | [ ] | TZ §12.7 / PRD §4.1.3; ADR finance-migration-machine; `/settings/migration`; `migration-machine-authz/validate/keys.spec.ts`; `migration-machine-gone.e2e-spec.ts` (410); UAT-SMOKE FIN-MIG-01 + `reports/finance-mig-uat-signoff.md` | Scaffold ✅ (PRD + negatives). Pilot `[ ]`. **Out of W6 BE rollup** (field UAT open) — does not darken Finance BE ✅. Does **not** flip AC-FIN-GL / AC-FIN-INV / AC-FIN-HR. |
| AC-FIN-CON | Construction commercial spine: ContractAmendment + SOV + change-request draft + estimate SOV seed | 🟡 | [ ] | `contract-amendment.spec.ts` + `estimate-sov-seed.spec.ts`; FIN-CON-01; `/contracts/[id]` SOV editor + amendment ModalShell | **Out of W6 BE rollup.** Negatives: source duplicate; activate below committed; SOV seed skip manual/idempotent. playbook SCREEN; not SHIPPED. Does **not** flip AC-FIN-GL / AC-FIN-ARAP. |
| AC-FIN-PAYAPP | PayApplication + retention + journal post | 🟡 | [ ] | `contract-amendment.spec.ts` retention math; FIN-PAYAPP-01; SKU `contract_payapp_ks` | **Out of W6 BE rollup.** Over-SOV refuse; playbook SCREEN `/pay-applications` + `/[id]` lifecycle. |
| AC-FIN-KS | KS-2 / KS-3 print snapshots | 🟡 | [ ] | print-html builders; FIN-KS-01; `/print/ks2|ks3/[id]` + detail imprint | **Out of W6 BE rollup.** Frozen on APPROVED; not fiscal. |
| AC-FIN-TENDER | Tender open/award/cancel → draft Contract | 🟡 | [ ] | `tender-award.spec.ts`; FIN-TENDER-01; SKU `procurement_tenders_pro` | **Out of W6 BE rollup.** Double-award / no-bids refuse; ENTITY_REF bids + entitlement empty. |
| AC-FIN-BUDGET-COMM | Commercial management budget + execution trace (COMMERCIAL; deepen §4.16) | 🟡 | [ ] | `gov-budget-ledger.spec.ts` reserve cases; COVERAGE FIN-BUDGET-COMM-01 | **Out of W6 BE rollup.** `BudgetYear.mode=MANAGEMENT`; SKU `mgmt_budget_pro`; soft/hard reserve; `/gov-budget` UI; UAT open — not Scaffold ✅. Does **not** flip AC-FIN-GL. |

**Edition / wave rollup (BE only)** = worst(Scaffold of in-scope ACs) → **✅**.  
**AC-FIN-AUTH-UNIFIED, AC-FIN-RBAC, AC-FIN-REF, AC-FIN-DAY, AC-FIN-TAX-SCHEME, AC-FIN-EQAIME-DAY, AC-FIN-FACT-QUEUE, AC-FIN-PROVISIONAL-VAT, AC-FIN-AUD, AC-FIN-MIG, AC-FIN-CON, AC-FIN-PAYAPP, AC-FIN-KS, AC-FIN-TENDER, and AC-FIN-BUDGET-COMM are out of Scaffold BE rollup** (field Pilot open, SCREEN residuals, API-only watchers, or doc debt) — they do not darken BE ✅ and do not flip AC-FIN-GL or AC-FIN-TAX. AC-FIN-MIG is Scaffold ✅ but still excluded from the W6 BE rollup until Pilot lab.  
**Direct bank sync (2026-10-31):** default `off`. Not a new AC row and not Scaffold ✅. Does not change the BE rollup.
**Org access keys (2026-11-10):** PASHA / ABB / Birbank reads take the org secret from the platform (`BANK_*`). Missing key is 503 and does not call the bank. ƏMAS submit uses `GOV_EMAS` when the gateway URL is set. ASAN ID is read from `GOV_ETAXES` (settings value remains a fallback; the settings form no longer writes it). Not Scaffold ✅. Not Pilot. Does not change the BE rollup.  
**Taxpayer and signature stubs (2026-10-31):** `settings.tax.taxLookupMock` and `signatureGatewayMock` default off. FIN-ASAN-01 stays API/STUB. Not Scaffold ✅. Does not change the BE rollup.  
**Audit hash writer (2026-10-31):** VAT threshold `THRESHOLD_HIT` uses `AuditService`. AC-FIN-AUD stays 🟡. Not Scaffold ✅. Does not change the BE rollup.  
**Audit chain ops (2026-12-01):** advisory-lock append + aggregated bank failure audit; SuperAdmin `/admin/security-blocks` diagnose/reseal/lift; `OrganizationSecurityIncident`. FIN-AUD-02 API until UAT-SMOKE. ADR finance-audit-chain-serialization. Does not flip AC-FIN-AUD Scaffold or BE rollup.  
**Close prompt (2026-10-31):** earliest unclosed past month. Not a new AC row and not Scaffold ✅. Does not change the BE rollup.  
**Hotel day documents (2026-10-31):** list is `/reporting/hotel-day-documents`, not inventory. The row opens the package lines (revenue, sku, payments, deposits). Quantity purpose is labeled. A rejection notifies the owner and the accountant. The same reason does not notify again. Not a new AC row and not Scaffold ✅. FIN-02 stays HEADLESS. Does not change the BE rollup.  
**Satellite SKU park (2026-12-23):** FIN-SKU-MAP-01 API + SCREEN `/inventory/satellite-sku-mapping`; ADR finance-satellite-sku-park. AC-FIN-DAY stays 🟡 (unit tests only; no field UAT). Not Scaffold ✅. Does not change AC-FIN-EVT Scaffold ✅ or the finance BE rollup.  
**Sidebar UI debt polish (2026-11-01):** PageHeader/Badge/CatalogField/modal/table tokens on Home→Reports. Residual PARTIAL tail closed same day (cash CatalogField, report DATA_TABLE, tax/vat/profit-tax MODAL). Not a new AC row and not Scaffold ✅. Does not change the BE rollup or Pilot-ready.  
Do not call this table «product readiness».

**SaaS Wave 3 (PR13 audit + contract):** Finance request-tenants via Nest `TenantContextInterceptor` + `tenantContextStorage` (`runWithTenantContext*`), not kit `enterSatelliteTenant`. Documented in `docs/module-maps/finance-core-tenant.md`; CI `finance-tenant-contract.yml` + `tenant-context.contract.spec.ts` (**27** Postgres/ALS/interceptor cases). Not enrolled in `check:nest-request-tenant`. Production SHARED process bind does not replace JWT org. **FIN-TENANT-O1** lazy-Prisma ALS fix landed PR [#275](https://github.com/china630/era-365/pull/275) (+ integration **8**). Wave 3 did **not** port kit ALS or change runtime handlers.
### Residual register

| AC | Residual | Severity | Status |
|----|----------|----------|--------|
| AC-FIN-BUDGET-COMM | Field UAT + deeper payment/PO auto-reserve | Out of BE rollup | API / SCREEN |
| Pilot lab / field | UAT signoff / customer | Out of BE plan | Owned by UI/lab plan |
| UI / Demo depth | Payroll / FA surfaces | Out of BE plan | Product-Readiness UI 🟡 · Demo ❌ |
| AC-FIN-AUTH-UNIFIED | Field UAT multi-org + holding switch; Playwright staff login | Code | Out of BE rollup (🟡 API / SCREEN) |
| AC-FIN-RBAC | Field UAT deny paths + SHOW claim | Code | Out of BE rollup (🟡 SCREEN) |
| AC-FIN-TAX-SCHEME | No UAT; a guest hotel card payment and a card deposit refund with no company VÖEN are tagged; a company card, bank transfer, and cash stay unmarked; watcher does not post | Code | Out of BE rollup (🟡 API) |
| AC-FIN-EQAIME-DAY | No UAT; does not enable S2S; clinic and F&B have no night-audit gate | Code | Out of BE rollup (🟡 API) |
| AC-FIN-FACT-QUEUE | No UAT; does not block open-month posting; clinic and hotel night audit are not this gate | Code | Out of BE rollup (🟡 API) |
| AC-FIN-PROVISIONAL-VAT | No UAT; no cash refund; no live amendment send; does not extend AC-FIN-TAX | Code | Out of BE rollup (🟡 API) |
| AC-FIN-AUD | Fuller AuthZ negatives for Scaffold ✅ (ledger-read non-owner mutation OK / security-audit 403; non-superadmin OWNER) | Code | Out of BE rollup (🟡); Wave C kit-align + Wave D both-journal UI landed 2026-10-29; OWNER door unit landed; FIN-AUD-01 COVERAGE stays SHIPPED; paths `/admin/audit` + OWNER `/admin/security-audit` |
| AC-FIN-MIG | Pilot lab / field signoff | Out of BE plan | Scaffold ✅ + SHIPPED; Pilot `[ ]`; out of W6 BE rollup until field |

### Negative-path proof index

| Suite | AC |
|-------|----|
| `era-finance-core/apps/api/__tests__/fin-gl-negative.spec.ts` | AC-FIN-GL |
| `era-finance-core/apps/api/__tests__/fin-arap-negative.spec.ts` | AC-FIN-ARAP |
| `era-finance-core/apps/api/__tests__/fin-inv-negative.spec.ts` | AC-FIN-INV |
| `era-finance-core/apps/api/__tests__/fin-evt-negative.spec.ts` | AC-FIN-EVT |
| `era-finance-core/apps/api/src/auth/auth-staff-login.spec.ts` | AC-FIN-AUTH-UNIFIED (out of BE rollup) |
| `era-finance-core/apps/web/__tests__/fin-bff-session.spec.ts` | AC-FIN-AUTH-UNIFIED (out of BE rollup) |
| `era-finance-core/apps/web/app/api/auth/sso/exchange/route.ts` | AC-FIN-AUTH-UNIFIED (BFF SSO ingress) |
| `e2e/unified-auth/finance-session.spec.mjs` | AC-FIN-AUTH-UNIFIED (cookie name smoke) |
| `era-finance-core/apps/api/src/prisma/tenant-context.contract.spec.ts` | COVERAGE FIN-TENANT-01; AC-FIN-AUTH-UNIFIED tenant contract (HEADLESS, out of BE rollup) |
| `era-finance-core/apps/api/__tests__/fin-cfg-negative.spec.ts` | AC-FIN-CFG |
| `era-finance-core/apps/api/__tests__/fin-hr-negative.spec.ts` | AC-FIN-HR |
| `era-finance-core/apps/api/__tests__/fin-tax-negative.spec.ts` | AC-FIN-TAX |
| `era-finance-core/apps/api/src/reporting/simplified-tax-watch.spec.ts` | AC-FIN-TAX-SCHEME (out of BE rollup) |
| `era-finance-core/apps/api/src/invoices/qaime-day-close.spec.ts` | AC-FIN-EQAIME-DAY (out of BE rollup) |
| `era-finance-core/apps/api/src/reporting/fact-queue.spec.ts` | AC-FIN-FACT-QUEUE (out of BE rollup) |
| `era-finance-core/apps/api/src/reporting/provisional-vat.spec.ts` | AC-FIN-PROVISIONAL-VAT (out of BE rollup) |
| `era-hotel-pms/__tests__/qaime-day-close-gate.spec.ts` | AC-FIN-EQAIME-DAY (out of BE rollup) |
| `era-finance-core/apps/api/__tests__/fin-fa-negative.spec.ts` | AC-FIN-FA |
| `era-finance-core/apps/api/test/rbac/rbac-bridge-sprint.spec.ts` | AC-FIN-RBAC (auditor belt) |
| `era-finance-core/apps/api/test/migration/opening-balances-finance.e2e-spec.ts` | AC-FIN-MIG (legacy 410) |
| `era-finance-core/apps/api/test/migration/migration-machine-gone.e2e-spec.ts` | AC-FIN-MIG (410) |
| `era-finance-core/apps/api/__tests__/migration-machine-authz.spec.ts` | AC-FIN-MIG |
| `era-finance-core/apps/api/__tests__/migration-machine-validate.spec.ts` | AC-FIN-MIG |
| `era-finance-core/apps/api/__tests__/migration-machine-keys.spec.ts` | AC-FIN-MIG |
| `era-finance-core/apps/api/test/trade-credit/trade-credit.service.spec.ts` | AC-FIN-TCC |
| `era-finance-core/apps/api/test/trade-credit/trade-credit-classifier.spec.ts` | AC-FIN-TCC |
| `era-finance-core/apps/api/test/trade-credit/trade-credit-limit.spec.ts` | AC-FIN-TCC |
| `era-finance-core/apps/api/test/trade-credit/trade-credit-policy.apply.spec.ts` | AC-FIN-TCC |
| `era-finance-core/apps/api/test/trade-credit/trade-credit-policy-leak.spec.ts` | AC-FIN-TCC |
| `era-finance-core/apps/api/test/trade-credit/trade-credit-phase2.spec.ts` | AC-FIN-TCC |
| `era-finance-core/apps/api/test/extra-fields/extra-fields.service.spec.ts` | AC-FIN-EXT |
| `era-finance-core/apps/api/test/saved-list-views/saved-list-views.service.spec.ts` | AC-FIN-VIEW |
| `era-finance-core/apps/api/test/invoices/invoice-print-snapshot.spec.ts` | AC-FIN-PRINT |
| `era-finance-core/apps/api/src/audit/mutation-audit-exempt.spec.ts` | AC-FIN-AUD (kit deny-list; out of BE rollup) |
| `era-finance-core/apps/api/test/privacy/data-masking.service.spec.ts` | AC-FIN-AUD (kit `isAuditPiiKey` + Finance extras; out of BE rollup) |
| `era-finance-core/apps/api/src/admin/admin-security-audit.controller.spec.ts` | AC-FIN-AUD (OWNER door; out of BE rollup) |
