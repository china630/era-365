# Coverage — finance

Update **this** file when a finance capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## Unified staff auth (era-finance-core)

| ID | Capability | Doc | API | OpsUI | SatAdmin | OrgOwner | SuperAdmin | Status | Blocker |
|----|------------|-----|-----|-------|----------|----------|------------|--------|---------|
| UNIFIED-AUTH-01 | `era_finance_session` httpOnly + Orchestrator verify; `/buyer` isolated | [ADR](../adr/unified-auth-and-sessions.md) | Y orch verify with **orgNo** → UUID; industry login form + BFF; **request tenant:** Nest `TenantContextInterceptor` + `runWithTenantContext*` (not kit ALS); CI `finance-tenant-contract.yml` | Y `/login` **`auth.organizationIdLabel`** (RU/AZ i18n audit) + recent-login datalist + `loginId` **az/ru/en** | — | Y local login + launcher SSO | — | API | **Actors:** Doc Y · OpsUI Y SCREEN · SatAdmin — · OrgOwner Y · SuperAdmin —. PR #231 `f2c7c3eec` CI i18n. **PR #243:** kit login invalid body → **400** `STAFF_LOGIN_INVALID_BODY`; User PK vs orch until separate finance procedure (audit HMAC chain — **no** `scripts/unified-auth` SQL). **PR #272:** shared Redis revocation — **r2** ADR §3.2.1 ERP logout does **not** receive `refresh_token_ext`; extension via `POST /api/auth/extension/logout`; org-switch preserves `sid`; BFF refresh **503** without cookie clear; **r2–r3** `fin-api`/`api-client`/`auth-context` — `unavailable` on upstream **503** keeps cached user (no forced `/login`); negatives: `fetch-finance-bff-session.spec.ts` (**3**), `fin-api-session-unavailable.spec.ts`, `api-client-503-recovery.spec.ts`, kit `staff-session-revocation` + Redis IT, `staff-session-revocation-e2e-round2.spec.mjs`, `finance-session-unavailable-browser.spec.mjs`. AC-FIN-AUTH-UNIFIED 🟡 |
| FIN-TENANT-01 | Per-request Nest tenant bind (Finance ALS, not kit) | [Tenant map](../module-maps/finance-core-tenant.md) · [ADR](../adr/unified-auth-and-sessions.md) §1.1 | Y ALS + interceptor + Prisma extension; CI `finance-tenant-contract.yml`; Postgres contract **27** cases (A↔B read/update/delete, stamp-create, null-org, admin bypass); **not** `check:nest-request-tenant` | — | — | — | — | API | **Actors:** Doc Y · API HEADLESS · OpsUI — · SatAdmin — · OrgOwner — · SuperAdmin —. SHARED process bind ≠ JWT org. Field multi-org UAT open — not SHIPPED |
| FIN-TENANT-O1 | ALS `runWithTenantContextAsync` awaits lazy Prisma inside `run`; public scan + guards + workers keep tenant filter | [ADR](../adr/saas-request-tenant-and-vendor-bridges.md) · [Tenant map](../module-maps/finance-core-tenant.md) · [TZ §16](../../era-finance-core/TZ.md) | Y `tenant-context.ts`, `organization-scan.ts`; contract **27** + Postgres `tenant-context-async.integration.spec.ts` (**8**) | — | — | — | — | API | **Actors:** Doc Y · OpsUI — · SatAdmin — · OrgOwner — · SuperAdmin —. PR [#275](https://github.com/china630/era-365/pull/275) fixes PR13 inventory. HEADLESS — not SHIPPED. No UAT-SMOKE |

## Finance ↔ clinic (`CLI-*`)

### MDM natural-person identity

| ID | Capability | Doc | API | OpsUI | SatAdmin | OrgOwner | SuperAdmin | Status | Blocker |
|----|------------|-----|-----|-------|----------|----------|------------|--------|---------|
| FIN-CIT-01 | Natural person via MDM (HR/CP) | TZ §28.2 | Y | — | Y | Y | — | SHIPPED | — |
| FIN-HR-MDM-01 | Employee payroll mirror + MDM person read-through | ADR | Y | — | Y | Y | — | SHIPPED | Plan D — no local FIN/name |
| FIN-HR-AL-01 | Aktiv list report (JSON + Excel) MDM ops-profile read-through | TZ | Y | Y `/employees` export | Y | Y | — | API | WS1 restore; full PersonHrProfile batch deferred |
| FIN-HR-PAY-01 | Payroll depth: slip lines, tariff/supplement, night/OT, seniority leave, email payslips, per-diem trips | TZ tender | Y | Y `/payroll` | Y | Y | — | API | WS1 restore; UAT-SMOKE pending |
| FIN-HR-MIN-01 | CP minute buckets → payroll premiums / unpaid | ADR cp-workforce-floor-attendance | Y | Y `/payroll` slip lines | — | — | — | API | Wave 11; OT/holiday/rest floor ×2; MGMT hours unchanged; no UAT-SMOKE |
| FIN-FA-LC-01 | Fixed asset lifecycle events + card history | TZ | Y | Y `/fixed-assets` | Y | Y | — | API | WS3 |
| FIN-IA-01 | Intangible assets + amortization | TZ | Y | Y `/intangible-assets` | Y | Y | — | API | WS3 |
| FIN-STAT-01 | Goskomstat statforms engine (1-müəssisə, 1/4-əmək, 1-İKT) | TZ | Y | Y `/reporting/statforms` | — | Y | — | API | compliance_pro\|tax_pro |
| FIN-CONTRACT-01 | Contract ACTIVE/expiry/amount hard-block + cron EXPIRED | TZ | Y | — | Y | Y | — | API | WS6 |
| FIN-WH-FORM-01 | Forma-5 / Forma-2 statutory warehouse prints | TZ | Y | Y inventory | Y | — | — | API | WS6 |
| FIN-PROC-01 | ProcurementProtocol + Bid + AP aging + creditor plan | TZ | Y | Y `/procurement/protocols`, `/reporting/ap-aging` | Y | Y | — | API | WS6 |
| FIN-SUBCONTO-01 | Subconto + BRANCH multi-branch valueRef | ADR | Y | — | Y | Y | — | API | `ERA_SUBCONTO_ENABLED`; [ADR](../adr/subconto-branch-dimension.md) |
| FIN-CP-MDM-01 | Counterparty ИП FIN → globalPersonId | ADR | Y | — | Y modal | Y | — | SHIPPED | — |

## era-finance-core (highlights)

| ID | Capability | SatAdmin | Status | Blocker |
|----|------------|----------|--------|---------|
| FIN-01 | GL / documents ERP | Y web | SHIPPED | — |
| FIN-MIG-01 | Migration machine: Excel templates per kind, master/draft upload, validate + assemble, workforce pull | Y `/settings/migration` (OpsUI + OrgOwner ACCOUNTANT/OWNER); SatAdmin —; SuperAdmin —. API `api:migration.upload` / `api:migration.assemble` | SHIPPED | Dual-zone Upload+Assemble; DatePicker + Baku UI; trial000; AP opening Txn; PARTIAL advances / Evidence VAT; legacy 410; UAT-SMOKE FIN-MIG-01 + [reports/finance-mig-uat-signoff.md](../../reports/finance-mig-uat-signoff.md). AC-FIN-MIG Scaffold ✅; Pilot/`ga` unchanged |
| FIN-AUD-01 | Mutation audit Layer A (Nest interceptor) + hash-chain / archive | Y `/admin/audit` + OWNER `/admin/security-audit` (+ matching APIs; canonical filters incl. `entityId`); EN/RU/AZ i18n (2026-12-01: full RU≡AZ≡EN leaf parity in Finance bundle); `AuditMutationInterceptor` | SHIPPED | Reference Layer A. Chain append serialized (advisory lock); bank sync writes one aggregated failure. ADR finance-audit-chain-serialization. AC-FIN-AUD stays 🟡 (AuthZ negatives residual). **2026-12-10** production requires `AUDIT_HASH_SECRET` and `PAYROLL_EXPORT_SIGN_SECRET` (no public default). OpsUI / OWNER actors unchanged. |
| FIN-AUD-02 | HARD_BLOCK_PLATFORM SuperAdmin diagnose / reseal / lift | — OpsUI; — SatAdmin; — OrgOwner; Y SuperAdmin `/admin/security-blocks` + `GET/POST /api/admin/security-blocks` (+ CLI `audit:reseal`) | API | UI screen + API + incident classification landed 2026-12-01; UAT-SMOKE SuperAdmin path pending after image deploy → then SHIPPED. Droplet NAFTA/ERA-365 resealed+lifted (ops). |
| FIN-GL-02 | Manual adjusting journal (əl ilə tənzimləmə) | Y `/accounting/adjustments` | SHIPPED | ADR wave 3: preview/PDF/reverse/copy; reason required; USER 403; UAT-SMOKE § Manual adjusting journal |
| FIN-AR-CRADJ-01 | Invoice credit adjustment (internal remaining) | Y `ViewInvoiceModal` | SHIPPED | VAT split REVENUE 601/545/211; `CREDIT_ADJUSTMENT` + reversal; overpayment CTA; UAT-SMOKE § Invoice credit adjustment |
| FIN-FA-DON-01 | FA in-kind donation (capitalization) | Y `/fixed-assets` lifecycle | SHIPPED | `creditSource=DONATION`; note ≥10; UAT-SMOKE § FA donation |
| FIN-02 | Satellite event worker | — | HEADLESS | by design. 2026-10-31: main queue and clinic/staff fan-out job ids strip `:`, so `hotel-na:YYYY-MM-DD` and workforce keys can enqueue. **2026-12-23:** unknown qty SKU parks with notification; money + known qty post. Accountants map at `/inventory/satellite-sku-mapping` (see FIN-SKU-MAP-01). Hard GL/warehouse reject still reposts from `/reporting/hotel-day-documents`. Jest: `satellite-sku-mapping.service.spec.ts`, `hotel-day-unknown-sku.policy.spec.ts`. Quantity purpose is labeled. Audit hashes sort nested JSON so a row still verifies after Postgres reads it back. |
| FIN-SKU-MAP-01 | Satellite SKU mapping queue (park + alias repost) | OrgOwner ACCOUNTANT Y `/inventory/satellite-sku-mapping`; API `GET/POST /api/inventory/satellite-sku-mapping` (`api:ledger.post`) | API | [ADR](../adr/finance-satellite-sku-park.md). Reposts pending qty (`sku-park:{id}`). UUID product picker only; no UAT-SMOKE / Playwright fixture. FIN-02 worker stays HEADLESS. |
| FIN-03 | e-qaimé | stub modal | STUB | prod cert |
| FIN-EQAIME-01 | e-Qaimə S2S submit + invoice eqaime status. ASAN ID is read from the platform access tab (`GOV_ETAXES`); a previously stored settings value is only a fallback. The finance settings form does not write it | Y `/sales/invoices` | STUB/API | `ERA_EQAIME_S2S_ENABLED`; 503 `RPA_FALLBACK` — [ADR](../adr/eqaime-s2s-submission.md) |
| FIN-EQAIME-DAY-01 | Org rule: night audit stays open until a registered invoice has an e-qaimə number; manual link does not submit | Finance org staff Y `/settings/organization` + `/sales/invoices` list and invoice card; Hotel OpsUI Y `/night-audit` gap list and check-day stop | API | Does not enable S2S. A blank number still holds the day. No UAT-SMOKE. `FIN-EQAIME-01` stays STUB/API. [ADR](../adr/finance-tax-scheme.md) |
| FIN-FACT-QUEUE-01 | Month stays open while a bank line or posted cash order has no meaning from the closed list | Finance org staff Y `/reporting/fact-queue`, `/reporting` and dashboard close count, `/settings/organization` period-lock date | API | A payment already linked to the order is not a gap. Manual journal does not clear the row. Open-month posting still works. Home prompt offers the earliest unclosed past month (2026-10-31). No UAT-SMOKE. Does not extend AC-FIN-GL. [ADR](../adr/finance-per-book-period-close.md) |
| FIN-PROVISIONAL-VAT-01 | Purchase without an act or e-qaimə waits for the document; a filed declaration is not overwritten | Finance org staff Y `/purchases` status and document link, purchase form number; Y `/sales/invoices` create (scheme VAT list); Y `/reporting/tax-export` scheme recalc or amendment draft; Y period-lock date | API | No document posts the whole purchase to expense, not to inventory or input VAT. Linking the document moves goods to inventory and the tax against output VAT, with no cash movement. `GET /api/system/invoice-vat-rates` returns the scheme `vatPercent` only. Invoice lines store that percent; a line sent as exempt is refused. The recalc reads the scheme watcher and the saved export amount. An equal amount stays unchanged. `GENERATED` is recalculated in place. `CONFIRMED_BY_TAX` keeps the old amount. A non-retroactive higher tax does not draft an increase. The next month and the period-lock date stay open until the draft is marked sent. No live send. No UAT-SMOKE. Does not extend AC-FIN-TAX. [ADR](../adr/finance-tax-scheme.md) |
| FIN-EQAIME-02 | EQF registry by debtor | Y `/reporting/eqf-registry` | API | tax/reporting |
| FIN-ASAN-01 | ASAN İmza / SİMA gov-payload signing | Y org settings | API/STUB | Stub off unless `settings.tax.signatureGatewayMock`. Live URLs `ASAN_IMZA_API_URL` / `SIMA_QR_PAYLOAD_URL`. [ADR](../adr/asan-sima-gov-signature.md) |
| FIN-EQAIME-IN-01 | Incoming e-qaimə compare + ingest | Y network-inbox | API | amount/VÖEN MATCH/MISMATCH |
| FIN-04 | NAS / reference hub | Y `/admin/data` | SHIPPED | Q-01 commercial kassa **221** / bank **223**; NAS-GOV **101/103**; İ-05 **221/223** |
| FIN-TAX-01 | Tax declarations (simplified / profit / payroll); property = aggregate/preview | Y `/reporting/tax-export`, `/reporting/property-tax/preview` | API | tax_pro; property declaration-file export pending; UAT-SMOKE pending |
| FIN-TAX-02 | Profit tax adjustments + preview | Y API + tax-export | API | tax_pro |
| FIN-TAX-SCHEME-01 | Dated tax scheme + simplified-tax watcher (buckets, threshold, e-qaimə share, price marker) | Org staff Y `/reporting/tax-export` + org settings regime; SuperAdmin Y `/admin/data/tax-schemes` (list). Package apply is SuperAdmin API, no extra screen. Hotel night audit writes the guest-card tag; no new hotel control | API | Does not post and does not switch regime. A hotel guest card payment and a card deposit refund with no company VÖEN write the population tag; a company card, a bank transfer, cash, and a pending charge with no company link do not. `POST /api/admin/tax-schemes/package` upserts the same statutory row on SaaS and on-prem. No second formula. No UAT-SMOKE. [ADR](../adr/finance-tax-scheme.md) |
| FIN-STAT-01 | Goskomstat engine (1-müəssisə, 1/4-əmək, 1-İKT) | Y `/reporting/statforms` | API | compliance_pro or tax_pro |
| FIN-CTR-01 | Contract hard-block limit + expire cron | Y `/contracts` check-limit | API | contract_management_pro |
| FIN-INV-F5 | Forma-5 / Forma-2 statutory PDF | Y inventory shipments/adjustments | API | pdfkit |
| FIN-PRC-01 | Procurement protocols + Bid | Y `/procurement/protocols` | API | — |
| FIN-AP-01 | AP aging + creditor payment plan | Y `/reporting/ap-aging` | API | — |
| FC-FX-01 | Converter + revaluation on hub CBAR | Y | SHIPPED | hub SoR; Excel org uses `/settings/reference-data` |
| FC-FX-02 | Customs auto CBAR on bgdDate | Y | SHIPPED | Finance Trade Pro |
| FIN-ADV-01 | Advance reports registry (list/detail/post/print) | Y `/expenses/advance-reports` | SHIPPED | Wave 5 E7; `@RequiresModule(kassa_pro)` |
| FIN-ADV-02 | Advance report expense lines (cost account, VAT, receipt) + MXO link | Y advance report modal | SHIPPED | Wave 5 E7 |
| FIN-PRICE-01 | Price list CRUD + lines | Y `/catalog/price-lists` | SHIPPED | Wave 5 E7 |
| FIN-PRICE-02 | Discount rules + invoice price resolution | Y invoice create modal | SHIPPED | `PriceListsService.resolvePrice` |
| FIN-LANDED-01 | BGD landed cost allocation to SKU | Y `/customs/[id]` | SHIPPED | Wave 5 E7; `@RequiresModule(trade_pro)` — [ADR](../adr/landed-cost-allocation.md) |
| FIN-LANDED-02 | Product link on BGD line + batch cost update | Y customs detail | SHIPPED | `STAT_VALUE|WEIGHT|QUANTITY` methods |
| FIN-TRADE-01 | TradeContext DOMESTIC/EXPORT/IMPORT on invoices | Y `/sales/invoices` | SHIPPED | Wave 5 G9 — [ADR](../adr/trade-context-daxili-xarici.md) |
| FIN-TRADE-02 | Incoterms + export decl ref + Commercial Invoice PDF | Y invoice PDF | SHIPPED | Multilingual blocks |
| FIN-TRADE-03 | Import pipeline OCR→purchase→BGD→landed cost | Y `/customs`, `/purchases` | SHIPPED | `POST customs/import-pipeline` |
| FIN-WMS-01 | Bin-level balances (`BinBalance`) | Y `/inventory/wms-mobile` | SHIPPED | Wave 5 E6 — [ADR](../adr/bin-level-wms.md) |
| FIN-WMS-02 | Mobile scan receive/issue/transfer/adjust | Y `/inventory/wms-mobile` | SHIPPED | `@RequiresModule(inventory)` |
| FIN-WMS-03 | Warehouse zones + pick lists | Y WMS mobile + API | SHIPPED | put-away/picking |
| FIN-STAT-01 | Stat form definition catalog + generator | Y `/reporting/statforms` | SHIPPED | Wave 5 G3 — [ADR](../adr/statform-engine.md) |
| FIN-STAT-02 | Standard placeholder set (1-müəssisə, labor, production, prices) | Y statforms generate | SHIPPED | Verify official Goskomstat blanks before filing |
| FIN-STAT-03 | Stat form XLSX export + download history | Y `/reporting/statforms` | SHIPPED | `compliance_pro` or `tax_pro` |

---

## era-data-hub · FX (reference data)
| ID | Capability | Doc | API | Status | Blocker |
|----|------------|-----|-----|--------|---------|
| FC-REF-01 | Org-local Excel for FX, banks, calendar, HS | ADR reference-data | Y `/settings/reference-data` | API | SatAdmin upload requires `admin:org.settings`. Reads stay in this org: FX spot/range/convert, banks, calendar day/range/business days, HS. Does not write the shared hub. Mode is orchestrator `referenceSource`. UAT not walked |

## Production calendar (reference data)
| ID | Capability | OpsUI | SatAdmin | OrgOwner | Status | Blocker |
|----|------------|-------|----------|----------|--------|---------|
| FC-CAL-01 | Finance HR on hub calendar | — | Y | Y | SHIPPED | hub, or Excel calendar for that org |

## era-finance-core HR mirror (Plan A + B + C)

| ID | Capability | Doc | API | OpsUI | SatAdmin | OrgOwner | SuperAdmin | UAT-SMOKE |
|----|------------|-----|-----|-------|----------|----------|------------|-----------|
| FIN-HR-ABS-01 | Absence payroll mirror + calculators | TZ §7.0.2 | `GET /hr/absences`, vacation/sick calc | Y (read) | — | — | — | CP approve → Finance payroll list + syncAbsences |
| FIN-HR-MIN-01 | CP minutes → DRAFT payroll premiums | ADR cp-workforce-floor-attendance | `payroll.service` + `payroll-minute-premiums` | Y slip lines | — | — | — | Wave 11 API; OT/holiday/rest floor ×2; UNPAID_TIME; not SHIPPED |
| FIN-HR-CC-01 | CostCenter mirror (Department/JobPosition) | ADR cp-workforce-org-units | `GET /hr/departments`, `GET /hr/job-positions` | Y (read) | — | — | — | HEADLESS — CP org event → mirror row; UI banner → Workspace |

---
