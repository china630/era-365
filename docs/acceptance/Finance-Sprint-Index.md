# Finance — Sprint / Wave Index

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)  
**Readiness:** [`Finance-Product-Readiness-Matrix.md`](./Finance-Product-Readiness-Matrix.md)  
**AC Matrix:** [`Finance-Implementation-Matrix.md`](./Finance-Implementation-Matrix.md)

Header honesty = **Product Readiness** rollup (not «all ✅»).  
Current rollup: Gate ✅ · BE ✅ · UI 🟡 · Demo ❌ · Sell: do not claim GA — many FIN-* API-only  
**FIN-TENANT-O1 (2026-12-30, PR [#275](https://github.com/china630/era-365/pull/275)):** `runWithTenantContextAsync` awaits lazy Prisma inside ALS; Postgres regression **8** tests. COVERAGE `FIN-TENANT-O1` = API / HEADLESS. **No** Scaffold ✅ / SHOW / Gate / sell change. `finance.yaml` untouched. `era-readiness-matrix` N/A.  
**Finance PR13 review (2026-12-30, [#270](https://github.com/china630/era-365/pull/270) `77981abf6`):** `lint-cursor-rules` via `finance.mdc`; contract **27**; FIN-TENANT-O1 inventory (fixed in #275). AC-FIN-AUTH-UNIFIED 🟡. Gate/sell unchanged.

**Finance tenant contract PR13 (2026-12-30):** `finance-core-tenant.md`, `tenant-context.contract.spec.ts`, CI `finance-tenant-contract.yml`; COVERAGE `FIN-TENANT-01` API. AC-FIN-AUTH-UNIFIED 🟡 unchanged. No runtime port. Gate/sell/`finance.yaml` untouched.
**Unified auth PR5 (2026-12-26, PR #230):** Finance support via `/cp` only; `fin-cp-proxy` `finance_core` on support create; org-switch chat reset. UNIFIED-AUTH-01 API/actors deepen; AC-FIN-AUTH-UNIFIED 🟡 unchanged. No Scaffold ✅ / SHOW. Gate / sell / `finance.yaml` untouched. `era-readiness-matrix` N/A.  
**Unified staff auth PR3 audit (2026-12-26):** safe migration; SSO BFF + CP mint S2S; sessionVersion refresh — AC-FIN-AUTH-UNIFIED 🟡 unchanged. No Scaffold ✅ / no SHOW. Gate / BE / UI / Demo / Pilot / Sell unchanged. `finance.yaml` untouched. `era-readiness-matrix` N/A.  
**Unified staff auth PR3 (2026-12-26):** `era_finance_session` API + web BFF; UNIFIED-AUTH-01 API; AC-FIN-AUTH-UNIFIED 🟡.  
**Satellite SKU park (2026-12-23):** unknown qty SKU parks; map `/inventory/satellite-sku-mapping`. FIN-SKU-MAP-01 SCREEN. AC-FIN-DAY stays 🟡. No new Scaffold ✅. Rollup stays Demo ❌. Gate / BE / UI 🟡 / Pilot / Sell unchanged. `finance.yaml` untouched. `era-readiness-matrix` N/A.  
**Clinic consumables (2026-12-14):** day-document purpose `procedure_consumable` unchanged. Unknown SKU parked per 2026-12-23 wave (not document reject / not silent skip). No new Scaffold ✅. `finance.yaml` untouched. `era-readiness-matrix` N/A.  
**Page column (2026-12-10):** `/admin/links` uses the shared column. No new Scaffold ✅. Does not change Gate / BE / UI 🟡 / Demo ❌ / Pilot / Sell. `finance.yaml` untouched. `era-readiness-matrix` N/A.  
**Encrypted store (2026-12-10):** production reads the finance managed names only from `era_managed_secrets`. AC-FIN-AUD stays 🟡. Does not change Gate / BE / UI 🟡 / Demo ❌ / Pilot / Sell. `finance.yaml` untouched. `era-readiness-matrix` N/A.  
**Audit and payroll secrets (2026-12-10):** production requires `AUDIT_HASH_SECRET` and `PAYROLL_EXPORT_SIGN_SECRET`. AC-FIN-AUD stays 🟡. Does not change Gate / BE / UI 🟡 / Demo ❌ / Pilot / Sell. `finance.yaml` untouched. `era-readiness-matrix` N/A.  
**Hotel-payment cron (2026-12-06):** per-org context, filter on. AC-FIN-ARAP stays Scaffold ✅. Does not change Gate / BE / UI 🟡 / Demo ❌ / Pilot / Sell. `finance.yaml` untouched. `era-readiness-matrix` N/A.  
**Sync body (2026-11-26):** `placementFreeze` is on the DTO in `dev` `f51cf7c`. The droplet still rejects it until that image is deployed. AC-FIN-CFG stays Scaffold ✅ on the 401 / short-SSO negatives. Gate / BE / Demo / Pilot / Sell unchanged.  
**Bank sync (2026-10-31):** hourly poll does not write statements unless the org sets `bankingDirect.syncMode` to `mock` or `rest`. Taxpayer lookup and ASAN/SİMA stubs stay off unless the org settings say so. FIN-ASAN-01 stays API/STUB. VAT-threshold `THRESHOLD_HIT` is hashed; AC-FIN-AUD stays 🟡. The home close prompt offers the earliest unclosed past month. Rejected hotel day documents are under Reports, and the row opens the package lines, with quantity purpose labeled. A rejection notifies the owner and the accountant. The same reason does not notify again. **Migration machine (FIN-MIG-01):** SHOW / SHIPPED; AC-FIN-MIG Scaffold ✅ out of BE rollup — does not change Demo ❌ / Pilot / Sell.

---

## Wave board

| Wave | Gate | AC rollup (from Matrix) | Pilot-ready | Notes / log |
|------|------|-------------------------|-------------|-------------|
| W0 baseline | gate[x] | ✅ | [ ] | `reports/finance-stage-W0-signoff.md` scaffold-gate-pass |
| W6 Green BE | gate[x] | ✅ | [ ] | `reports/finance-be-negative-signoff.md` + `fin-*-negative.spec.ts` |
| W1 honesty | gate[ ] | ✅ | [ ] | Close UI/Demo residuals; UAT lab signoff |

## Backlog

| ID | Item | Status | Proof |
|----|------|--------|-------|
| S-1 | Stage-gate script green + signoff | [~] | `scripts/run-finance-stage-gate.mjs` |
| S-2 | Pilot lab UAT-SMOKE signed | [ ] | `era-finance-core/doc/UAT-SMOKE.md`; payroll depth UAT pending |
| S-3 | Field / customer sign-off | [ ] | — |
| S-4 | Green Scaffold BE Wave 6 negatives | [x] | `reports/finance-be-negative-signoff.md` |
| S-5 | Manual adjusting journal (əl ilə tənzimləmə) | [x] | ADR + `/accounting/adjustments`; negatives in `fin-gl-negative.spec.ts`; lab RT still S-2 |
| S-6 | Adjustments wave 2 (invoice credit, FA donation, basis link) | [x] | `credit-adjustment`, `DONATION`, `basisFixedAssetId`; UAT-SMOKE § wave 2 |
| S-7 | Invoice extra fields W1 | [~] | ADR Accepted; `/settings/extra-fields`; JSONB on Invoice; FIN-EXT-01 API |
| S-8 | Invoice saved views W2 | [~] | ADR W2; `/sales/invoices` class A + `saved-list-views`; FIN-VIEW-01 API |
| S-9 | Commercial invoice print W3 | [~] | ADR W3; print-snapshot + `/print/invoice/:id` + placeholders catalog; FIN-PRINT-01 API |
| S-10 | Finance Wave 5 CP grant doors | [~] | ADR finance-domain-permissions; FIN-RBAC-01 SCREEN; AC-FIN-RBAC 🟡 out of BE rollup; UAT-SMOKE § FIN-RBAC-01 — not SHOW |
| S-11 | Dated tax scheme + simplified-tax watcher | [~] | ADR finance-tax-scheme; FIN-TAX-SCHEME-01 API; AC-FIN-TAX-SCHEME 🟡 out of W6; guest card payment and card deposit refund with no company VÖEN are tagged; package upserts the same statutory row; not SHOW |
| S-12 | e-qaimə day-close rule | [~] | ADR finance-tax-scheme; FIN-EQAIME-DAY-01 API; AC-FIN-EQAIME-DAY 🟡 out of W6; FIN-EQAIME-01 stays STUB/API; not SHOW |
| S-13 | Fact queue on month close | [~] | ADR finance-per-book-period-close; FIN-FACT-QUEUE-01 API; AC-FIN-FACT-QUEUE 🟡 out of W6; period-lock uses the same refusal; does not extend AC-FIN-GL; not SHOW |
| S-14 | Provisional VAT and filed-period amendment | [~] | ADR finance-tax-scheme; FIN-PROVISIONAL-VAT-01 API; AC-FIN-PROVISIONAL-VAT 🟡 out of W6; whole purchase stays in expense until the document; recalc reads the scheme and the saved amount; invoice rate comes from the scheme; period-lock uses the same refusal; no cash refund; does not extend AC-FIN-TAX; not SHOW |
| S-15 | Mutation audit ecosystem align (deny-list / redaction kit + journal UI) | [~] | FIN-AUD-01 COVERAGE SHIPPED; Wave C kit-align + Wave D `/admin/audit` + OWNER `/admin/security-audit` CatalogField/EraListFilterBar/DatePicker 2026-10-29; AC-FIN-AUD 🟡 AuthZ negatives residual; Nest industry cutover is separate P0 debt; Gate/Pilot/edition unchanged |
| S-16 | Migration machine Upload + Assemble | [x] | FIN-MIG-01 SHIPPED; AC-FIN-MIG ✅; UI SHOW; UAT-SMOKE + `reports/finance-mig-uat-signoff.md`; Pilot `[ ]` |
| S-17 | Construction commercial product UI (SOV/PayApp/KS/tenders) | [x] | FIN-CON/PAYAPP/KS/TENDER playbook SCREEN; **2026-11-20** estimate-pack SOV seed consumer (`seedSovFromEstimatePackage`); AC 🟡 out of BE rollup; UAT open — not SHOW / Pilot / ga |
| S-BUDGET-COMM | Commercial management budget + execution trace | [~] | `mgmt_budget_pro` + MANAGEMENT mode + reserve API + `/gov-budget` Sidebar/i18n + CP toggle; AC-FIN-BUDGET-COMM 🟡; UAT open — [finance-commercial-budget-execution.md](../adr/finance-commercial-budget-execution.md); not SHOW / Pilot / ga |

Markers: `[ ]` · `[~]` · `[x]` · `[blocked]` · Gate: `gate[x]`
