# UI Coverage Board (derived — not a fourth SSOT)

Split by area so agents open one part. Content of each part is the original text. Links inside parts point one directory deeper.

# UI Coverage Board (derived — not a fourth SSOT)

**As of:** 2026-08-18 (waves A–C snapshot)  
**Purpose:** one screen for «what is true about UI now» — join Product-Readiness UI, COVERAGE actors, and API-without-screen holes.

**Not this page:** sell / show / pilot / `ga` — still only [`*-Product-Readiness-Matrix.md`](./README.md).  
**Not this page:** Scaffold BE — still Implementation-Matrix. OPEN/TOPO BE return: [BE-OPEN-AND-TOPO-RETURN.md](./BE-OPEN-AND-TOPO-RETURN.md).

**Fact sources:** [COVERAGE_MATRIX.md](../COVERAGE_MATRIX.md) (capability × actors) · Product-Readiness `## UI (short)` · LOCAL_UAT §5 modal CRUD (confirm before treating as current).

```
Ask «можно показывать / продавать?»     → Product-Readiness (UI column + Sell)
Ask «есть ли экран у API / какой класс?» → this board
Ask «SHIPPED для какого актёра?»        → COVERAGE_MATRIX
```

---

## Classes

| Class | Meaning | Paints product UI rollup? |
|-------|---------|---------------------------|
| **NONE** | Human must show/edit; API exists; no screen | **Yes** |
| **PARTIAL** | List/path exists; modal CRUD / density incomplete | **Yes** |
| **SCREEN** | Path exists; no UAT-SMOKE UI (Status often `API` + actor Y) | **Yes** |
| **SHIPPED** | Declared actor + UAT without curl | Fact on COVERAGE; not auto-SHOW |
| **SHOW** | Product-Readiness UI ✅ (lab or mvp-showable) | Product already green on UI |
| **HEADLESS** | No human show/edit by design | **No** |
| **VENDOR** | Stub / blocked vendor; screen will not close it | **No** (disclose in Sell) |

**Do not call Status=`API` «no UI»** when an actor column is Y — that is **SCREEN**.

**Close ladder:** NONE → SCREEN (page in nav + COVERAGE path) → SHIPPED (UAT-SMOKE UI) → SHOW (PRM UI ✅ + Demo/TE). SHOW ≠ Pilot ≠ `ga`.

---

## Residual register (same honesty as Green BE)

| Type | In UI rollup? | Examples |
|------|---------------|----------|
| NONE (our screen) | Yes | *(cleared 2026-08-18 — OPEN/PLACE now SCREEN)* |
| SCREEN (no UAT) | Yes | Finance tax/stat, Platform workforce |
| PARTIAL CRUD | Yes | Thin-industry admin (LOCAL_UAT §5) |
| VENDOR | No | KKM, HL7, WhatsApp, live e-taxes |
| HEADLESS | No | Workers, bank-core, Data Hub ops, bind/cfg/tenant schema |

---

## 1. Product rollup

Worst **in-scope** class (NONE < PARTIAL < SCREEN < SHIPPED < SHOW). HEADLESS / VENDOR excluded.

| Product | PRM UI | Demo / TE | UI class rollup | NONE (holes) | Notes |
|---------|--------|-----------|-----------------|--------------|-------|
| Hotel | ✅ | ✅ | **SHOW** | HOT-RPT-01/02 **SCREEN** (out of Hotel SHOW rollup); HOT-REV-01 **SCREEN** (out of Hotel SHOW rollup); HOT-RST-01 **SCREEN** (out of Hotel SHOW rollup) | HOT-06 **HEADLESS** (extension); KKM VENDOR; HOT-UE-01 SCREEN; HOT-CO-04 **SHIPPED** (unused-nights) |
| Bank | ✅ lab | ✅ | **SHOW** | — | BANK-REF-01 **HEADLESS** (file/env snapshot); rails VENDOR; ≠ full ABS |
| Bank DBO | ✅ lab | ✅ | **SHOW** | — | `/open-api` **SCREEN** (keys UI); AC-DBO-OPEN still Scaffold 🟡; ASAN VENDOR |
| Platform | 🟡 | 🟡 | **SCREEN** | — | Placement on platform; Control Home Structure + grace SCREEN; CP-SA-CONSOLE-01 platform-only after cutover redirects; CP-MAINT-01 `/maintenance` SCREEN (not SHOW); CP-SECRETS-01 `/settings/secrets` SCREEN (not SHOW); CP-SUPPORT-01 `/support` plus the shell launcher SCREEN (not SHOW); AC-CP-TOPO still Scaffold 🟡 |
| Clinic | 🟡 | 🟡 | **SCREEN** | CLI-10 visit CPOE + print **SHOW** (UAT punched; FHIR/whole-visit debt); CLI-47 TTK **SCREEN**/API (loss coefficient on the procedure form; UAT open → not SHOW); CLI-SVC-CONS-01 lab/diagnostic/visit consumables **SCREEN** on diagnostic catalog (visit BOM empty until a line is saved); CLI-49 physio **SCREEN** (S admin + chips + empty-catalog + rematch; UAT open); CLI-25/32/34 intake checklist + checkup print **SCREEN** (UAT open); CLI-25/48 Baku slots **SCREEN**; CLI-50 Nafta package Select + `?episode=` **SCREEN** (NONE→SCREEN Wave A); CLI-51 program quota knots `/admin/program-templates` **SCREEN** (Wave B); CLI-52 first-day confirm **SCREEN** (Wave C; no Confirm all); CLI-53 doctor bonus extras **SCREEN** (Wave D); CLI-54 multi-episode sanatorium list **SCREEN** (Wave E); CLI-55 episode-as-course one card + legend boxes + tab-row icons + walk-in close **SCREEN** (UAT open → not SHOW); CLI-56 care team multi-doctor **SCREEN** (UAT open → not SHOW); CLI-57 package/extras assign modal **SCREEN** (UAT open → not SHOW; 2026-12-17 super-admin v3 window uses one gray total stepper, a fixed 23-slot stay pane, a 440px stay-dot card, and a nested seat shell with footer tokens, still not SHOW); CLI-61 walk-in groups list+modal **SCREEN** (UAT §11a open → not SHOW); CLI-62 open attendance + SAME_DAY **SCREEN** (UAT §11b open → not SHOW); CLI-69 courses without room New course menu **SCREEN** (UAT §11c open → not SHOW); CLI-71 paid doctor visit window **SCREEN** (UAT open → not SHOW); CLI-65…68 care plan/diets/waitlist/KPI **SCREEN**; CLI-23 LIS connectors/templates/labels admin **SCREEN** (Status=API); CLI-PORTAL-V2 / TELEHEALTH / INS-ITS / PRESCRIPTION / PATIENT-FORMS **SCREEN** (UAT open → not SHOW); CLI-RBAC-01 `/admin/access` **SCREEN** (UAT open → not SHOW); extra tickets `/reception/extra-tickets` **SHOW** (HOT-06 extension HEADLESS; Pay path CLI-57) | Fiscal VENDOR; live HL7 analyzers VENDOR (admin SCREEN); Demo 🟡 |
| Finance | 🟡 | ❌ | **SCREEN** | — (ERP paths exist) | tax/stat/contracts/PayApp/tenders/EQF = SCREEN; FIN-SKU-MAP-01 `/inventory/satellite-sku-mapping` **SCREEN** (2026-12-23, UAT open); worker HEADLESS; e-qaimé VENDOR |

| F&B | 🟡 | 🟡 | **SCREEN** | — | Person card N/A (staff via HR); admin menu/tables/settings/daily-menu/buffet Done; **FNB-WEB-PR3** `/garson` · `/kds` · `/print-queue` + settings kitchen delivery; **FNB-WEB-PR4** `/checks/period` · `/dashboard/period` + **новый** guest/public/print header (**SCREEN**, PR #274 `fnb-pr4-r3-*` UAT; field unsigned); KKM VENDOR |
| F&B | 🟡 | 🟡 | **SCREEN** | — | Person card N/A (staff via HR); admin menu/tables/settings/daily-menu/buffet Done; **FNB-WEB-PR3** `/garson` · `/kds` · `/print-queue` + settings kitchen delivery (**SCREEN**, UAT unsigned); **FNB-WEB-PR5** new-mode bell + three-button manager approval + `/manager-requests` (**SCREEN**, real orchestrator browser E2E az/ru; signed UAT **19.13** unsigned); KKM VENDOR |

| Retail | 🟡 | 🟡 | **SCREEN** | — | No customer `globalPersonId` SoR; admin replenishment + supplier-match/settings/stock-check done; fiscal VENDOR |
| CRM | 🟡 | 🟡 | **SCREEN** | — | Person card **Done** (Lead FIN); create-lead + import + selections/warranty ModalShell; WA VENDOR |
| Auto | 🟡 | 🟡 | **SCREEN** | — | VÖEN legal only; no person card; admin settings + appointments + work-orders modal flows done |
| Construction | 🟡 | 🟡 | **SCREEN** | — | VÖEN legal only; Wave 4 hub + BIM lite SKU-gate + staff-provision API; UAT open → not SHOW |
| Wholesale | 🟡 | 🟡 | **SCREEN** | — | VÖEN legal only; import-orders modal + pick-lists/settings done |
| Logistics | 🟡 | 🟡 | **SCREEN** | — | No person / VÖEN UI; trips create modal + detail/settings modals done |
| Data Hub | n/a | 🟡 | **HEADLESS** | — | API product; Swagger ≠ ops UI |

**Read:** most volume is SCREEN / PARTIAL, not missing pages. True curl-only holes are the NONE column.

---

## How to manage (same key as Green BE)

1. **Weekly / owner:** table 1 only.  
2. **Sprint:** table 2 NONE first, then SCREEN (UAT), then PARTIAL.  
3. **Same PR** when a class changes: this board + COVERAGE row + Product-Readiness `## UI (short)` + Implementation-Matrix if AC color changes.  
4. **PRM UI column** copies sell/show honesty; it does **not** hide NONE (DBO: UI ✅ lab **and** OPEN NONE called out).  
5. **Gate:** `npm run check:acceptance` — this file must exist; each Product-Readiness must link here.  
6. **Later (optional):** route scanner (list/mutate minus `/internal`, cron, events) → page/modal in nav. Catches NONE, not SHOW.  
7. **Forbidden:** answering sell from this board; marking SCREEN as «no UI»; flipping SHOW/`ga` from SHIPPED alone; excluding NONE from rollup without an owner line here.

---

## Parts

| Part | KB |
|------|----|
| 2. Work queue (capability grain) | [2-work-queue-capability-grain-notes-1.md](./UI-COVERAGE-BOARD/2-work-queue-capability-grain-notes-1.md) (0.1 KB) |
| 2. Work queue (capability grain) 1 | [2-work-queue-capability-grain-rows-1.md](./UI-COVERAGE-BOARD/2-work-queue-capability-grain-rows-1.md) (28.0 KB) |
| 2. Work queue (capability grain) 2 | [2-work-queue-capability-grain-rows-2.md](./UI-COVERAGE-BOARD/2-work-queue-capability-grain-rows-2.md) (27.9 KB) |
| 2. Work queue (capability grain) 3 | [2-work-queue-capability-grain-rows-3.md](./UI-COVERAGE-BOARD/2-work-queue-capability-grain-rows-3.md) (0.7 KB) |
| 2. Work queue (capability grain) | [2-work-queue-capability-grain-notes-2.md](./UI-COVERAGE-BOARD/2-work-queue-capability-grain-notes-2.md) (0.0 KB) |
| Changelog | [changelog-notes.md](./UI-COVERAGE-BOARD/changelog-notes.md) (0.0 KB) |
| Changelog 1 | [changelog-rows-1.md](./UI-COVERAGE-BOARD/changelog-rows-1.md) (27.8 KB) |
| Changelog 2 | [changelog-rows-2.md](./UI-COVERAGE-BOARD/changelog-rows-2.md) (27.9 KB) |
| Changelog 3 | [changelog-rows-3.md](./UI-COVERAGE-BOARD/changelog-rows-3.md) (22.0 KB) |
