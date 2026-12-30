# F&B — Implementation Matrix (AC / Scaffold BE)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.2  
**Not readiness:** for sell/show/UI use [`Fnb-Product-Readiness-Matrix.md`](./Fnb-Product-Readiness-Matrix.md)  
**Coverage facts:** [`COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md)

**Legend:** Scaffold ✅ / 🟡 / `[ ]` · Pilot-ready `[x]` / `[ ]` / ⏸  
**Scaffold ✅** only with PRD wording + negative path + no Critical residual + not field-intent.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 UX `39ab528d5`):** new-mode Elektra — `ticketTotalAznFromTicket` respects server **0** (İkram-only close via panel, no `/pay`); VOID `requiresManager` → `ManagerPinModal` (`line-op-manager-pin`, FnbApiError.body); batch İkram reason labels + PIN `onSubmit` return. **No Scaffold ✅**. Proof: `fnb-new-mode-ui-logic.spec.ts` + jest **273**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 post-r3 `7f4397d36`):** NO-GO remediation — kitchen-live empty-source close (İkram/Zayi stay open); line-op dialog reset on open; split copies modifiers + schedule fields; invalid qty **400**; `webPrecheckPrinterConfiguredFromJob` (job relay only); classic `discountAzn` row; batch İkram/Zayi PIN → `ManagerPinModal`. **No Scaffold ✅** (spec wave; browser UAT unsigned). Proof: `ticket-batch-move-op.spec.ts` (kitchen close, job precheck, invalid qty) + jest **268**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review r3 `e9c5199d1`):** r3 NO-GO: move/op **transaction client** for totals + empty-source close; `TicketMoveError` codes; partial qty line split; relay-only `printerConfigured`; batch per-item permissions + outlet guard + per-line audit; discount **amount** API + modal; manager PIN lockout + PinPad. **No Scaffold ✅** (spec wave; browser UAT unsigned; void AuthZ 11.6.4 still PR5). Proof: `ticket-batch-move-op.spec.ts` + `fnb-web-pr2.spec.ts` + jest **263**; `lint:design-tokens` PASS. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review r2 `74d360076`):** r2 NO-GO remediation: batch line op/move in single Prisma tx; void `reason` optional server; outlet-scoped `GET /api/shifts/open`; precheck `printerConfigured` + browser print gate; pay response `fiscal.skipReason`; new-mode unsent/PIN/card confirm modals; order-grid diacritic search; line notes PATCH. **No Scaffold ✅** (spec wave; browser UAT unsigned; discount sum API still %; void permission PR5). Proof: `fnb-web-pr2.spec.ts` (precheck/printer, fiscal parse, void/shift grep) + fnb jest 256; `lint:design-tokens` PASS. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review `42d6b81e7`):** Spec §26 PR2 engineering deepen (new mode `/floor`): line ⋮ ops, ikram/zayi + move-lines modals, hall ticket picker, pay/cash UX partial §14, auto-shift float UI + `canRaiseAutoOpeningCash`, `POST /api/shifts/open` fiscal live (`eraFiscalLiveEnabled`), void ticket `reason`, precheck browser print isolation. **No Scaffold ✅** (no PRD AC — spec wave; UAT unsigned; pay fiscal result partial). Proof: `fnb-web-pr2.spec.ts` (diacritics, precheck gate, shifts_open import). BE rollup unchanged. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #255 narrow `ab510bc1b`):** Removed manual float patch on existing OPEN (return unchanged, ADR deferred section); desktop `shift.open` keeps lock without sync PMS; docs use **new mode** in PR-added rows only. **No Scaffold ✅**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #255 final `f755eede5` + merge `master`):** Merged `master` (`check:nest-request-tenant` enforce). `GET /api/auth/terminal` → `runWithSatelliteTenant` from terminal cookie. Manual shift open **awaits** `reportPosShiftStatus` on new OPEN; auto-open stays best-effort + log; existing OPEN unchanged (float deferred per ADR). Desktop `shift.open` lock, no sync PMS. `clock-session` roster/outlet; precheck excludes VOID; new-mode SHIFT_STALE role copy (`shift-gate-errors.ts`). Full fnb jest 249 tests. **No Scaffold ✅**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #255 FNB-WEB-PR1 — foundation + NO-GO `71abbf4bf`):** FNB-WEB-PR1 API/SCREEN (spec `docs/products/era-fnb-pos-web-ui-spec.md` §26 PR 1). Auto-open: advisory lock, **commit shift in tx**, PMS status report **after** commit (`reportPosShiftStatusBestEffort`, timeout); manual `POST /api/shifts/open` shares lock + **P2002** → existing OPEN (no 500). Web PIN **`login` + `pin` only** (no terminal staff list / no web `staffId`; desktop v1 pin untouched); `StaffCardSwitch` login+PIN+card; ambiguous login → `INVALID_LOGIN_OR_PIN`; lockout copy §6.3.4. Clock-in §16.2.1: `PinClockEvent.staffRosterId` + `outletId`; PIN session `/api/labor/clock` restricted to own roster. SHIFT_STALE §13.1.3 (+ Z when `mayClose`). Ticket outlet guard on covers/precheck. `GET /api/auth/login` BFF; `GET /api/dashboard/today` + UI require `screen:sales`. ADR [era-pos-auto-open-cash-shift](../adr/era-pos-auto-open-cash-shift.md) §18.4. **No Scaffold ✅** (engineering wave — UAT unsigned). Proof: `__tests__/fnb-web-pr1.spec.ts`, `pin-clock-in.spec.ts`, `staff-roster-login.spec.ts`, `integration/fnb-shared-auth-tenant.integration.spec.ts` (two-org Postgres), COVERAGE `FNB-WEB-PR1` + `ROW_IDS.txt`. Spec §19 partial — see tracker below. BE rollup unchanged. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Spec §19 (PR 1 scope) — manual / UAT tracker**

| # | Criterion (abbrev.) | PR 1 | Proof |
|---|---------------------|------|-------|
| 19.1 | Login + PIN, no staff list; no 405/404 clock/403 fiscal badge | Partial API/SCREEN | Web `auth/pin` login+pin; `StaffCardSwitch` same; negatives in `fnb-web-pr1.spec.ts`; fiscal badge gated |
| 19.4 | Auto-open shift on first table action | API | `ensureOpenPosShiftForOutlet`; PMS after commit; race/P2002 in `fnb-web-pr1.spec.ts` |
| 19.6 | Precheck persists + print job | API | Outlet guard; `tickets__id_precheck` + `covers` PATCH |
| 13.1.3 / 16.2.1 | SHIFT_STALE copy + clock-in roster/outlet | Partial API/SCREEN | `shift-gate-errors.ts` + Floor/Orders/PosShift/new mode; `clock-session` roster/outlet; `pin-clock-in.spec.ts` |
| 19.17 | Dashboard 403 without `screen:sales` | API | `dashboard_today.ts` + `HomeDashboard` guard |
| 19.2–19.3, 19.5, 19.7–19.16, 19.18–19.19 | Later PRs | — | Not claimed in PR 1 |

**Closeout (2026-12-29 table create re-review `43a0e8c60`):** FNB-03 deepen + FNB-HALL-01 API/SCREEN. Exact typed outlet codes; `TABLE_DUPLICATE` only on table Nest routes (`describeTableRouteError`); other `P2002` → 500 (master). Owner-approved single-create grid auto-place vs legacy `(0,0)`. Admin modal save `busy` contract tests. **No Scaffold ✅** (bugfix / no PRD AC). Proof: `pos-table-create.spec.ts`, `pos-table-single-grid.spec.ts`, `tables-admin-saving.spec.ts`, `pos-table-code.spec.ts`. UAT FB-HALL-01 / UAT-SMOKE §7 unsigned. BE rollup stays ✅. Gate/Pilot/`fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-29 desktop 0.1.5 auth + release build):** FNB-DESKTOP-01 stays API/SCREEN. Hotfix: standalone login header + BFF token return; `wails3 generate bindings` before prod Vite (PR #236 plugin). No PRD AC sentence, so **no Scaffold ✅** (🟡 out of BE rollup). Proof: Go `login_parse_test.go` / `service_test.go`; `__tests__/fnb-bff-login-standalone.spec.ts`. UAT unsigned. Windows exe = release workflow (not field-signed here). BE rollup stays ✅. Gate/Pilot/`fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 Omnitech fiscal queue):** No new Scaffold ✅. FNB-02 stays STUB (field-intent). Prisma `FiscalSaleQueue` + background drain + ticket completion on direct fiscal pay; org `fiscalSettings` via Sync. Proof: kit `fiscal-queue.test.ts` / `omnitech.test.ts`. Gate/Pilot/`fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 Omnitech queue IN_FLIGHT):** Shared kit queue acquire before `driver.sale`; no satellite code change. FNB-02 STUB unchanged. Gate/Pilot/`fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-20 staff access cards):** FNB-CARD-01 is API/SCREEN. Floor staff can sign in or switch with an MSR/RFID card; PIN stays. Hash + last4 only. No PRD AC sentence, so **no Scaffold ✅** (🟡 out of BE rollup). Proof: `__tests__/fnb-access-card-parse.spec.ts`, `__tests__/fnb-access-card-api.spec.ts`. UAT unsigned. BE rollup stays ✅. Gate/Pilot/`fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-20 Elektra till modes):** FNB-HALL-01 and FNB-DESKTOP-01 stay API/SCREEN. Web and desktop tills default to Elektra (outlet cards, chessboard hall, 3-column order) and keep Classic 3-column as a header toggle. On shelled web pages the toggle sits in the left header slot; shell-parity for `fnb-pos` measured 0 violations. No PRD AC sentence, so **no Scaffold ✅** (🟡 out of BE rollup). Proof: `era-fnb-pos/__tests__/pos-ui-mode.spec.ts` (unknown mode falls back to elektra; classic stays) and desktop `frontend/src/ui/posUiMode.spec.ts`. UAT unsigned. Windows exe not built. BE rollup stays ✅. Gate/Pilot/`fnb.yaml` untouched. `era-readiness-matrix` N/A (no DELIVERY % / consumer-hook change).

**Closeout (2026-12-20 desktop ERA UI):** FNB-DESKTOP-01 stays API/SCREEN. The Windows frontend now uses ERA tokens and the ElektraWeb F&B layout (header, icon sidebar, six ops screens). Backend contracts unchanged. No PRD AC sentence, so **no Scaffold ✅** (🟡 out of BE rollup). Mocked Playwright covers the new shell. UAT unsigned. Windows exe not built. BE rollup stays ✅. Gate/Pilot/`fnb.yaml` untouched. `era-readiness-matrix` N/A (no DELIVERY % / consumer-hook change).

**Closeout (2026-12-20 desktop 0.1.4):** FNB-DESKTOP-01 stays API/SCREEN. Milestone 2.4 adds cash shift, X/Z, gün sonu, and a signed update check. No PRD AC sentence, so **no Scaffold ✅** (🟡 out of BE rollup). Negatives: `__tests__/fnb-desktop-shift.spec.ts` (X sales mismatch, drawer math) plus Go outbox/offline/signature tests. UAT unsigned. Windows exe not built. BE rollup stays ✅. Gate/Pilot/`fnb.yaml` untouched. `era-readiness-matrix` N/A (no DELIVERY % / consumer-hook change).

**Closeout (2026-12-20 desktop 0.1.3):** FNB-DESKTOP-01 stays API/SCREEN. Milestone 2.3 adds kitchen routing, TCP kitchen tickets, print-queue retry/relay, and the KDS board. No PRD AC sentence, so **no Scaffold ✅** (🟡 out of BE rollup). Negatives: `__tests__/fnb-desktop-kitchen.spec.ts` (bad document type, empty printer, copies out of range) plus device and pay specs. UAT unsigned. Windows exe not built. BE rollup stays ✅. Gate/Pilot/`fnb.yaml` untouched. `era-readiness-matrix` N/A (no DELIVERY % / consumer-hook change).

**Closeout (2026-12-20 desktop 0.1.2):** FNB-DESKTOP-01 stays API/SCREEN. Milestone 2.2 adds the payment window, room charge, closed-check actions, fiscal status, and local receipt/refund/drawer print. No PRD AC sentence, so **no Scaffold ✅** (🟡 out of BE rollup). Negatives: `__tests__/fnb-desktop-pay.spec.ts` (signature required, refund without right) plus device spec. UAT unsigned. Windows exe not built. Signature PNG is not stored. BE rollup stays ✅. Gate/Pilot/`fnb.yaml` untouched. `era-readiness-matrix` N/A (no DELIVERY % / consumer-hook change).

**Closeout (2026-12-11 desktop 0.1.0):** FNB-DESKTOP-01 is API/SCREEN. No PRD AC sentence, so **no Scaffold ✅** (🟡 out of BE rollup) even though `__tests__/fnb-desktop-device.spec.ts` covers pending-without-token, revoke, a network printer without a host, and op replay. UAT unsigned. Windows exe not built. BE rollup stays ✅. Gate/Pilot/`fnb.yaml` untouched. `era-readiness-matrix` N/A (no DELIVERY % / consumer-hook change).

**Closeout (2026-12-10 event token):** No new Scaffold ✅. Production outlet sync reads only `SATELLITE_EVENT_SERVICE_TOKEN`. No PRD AC sentence for that split. Gate/Pilot/`fnb.yaml` untouched. `era-readiness-matrix` N/A.

**BE deepen (2026-08-17):** Negative-path suites landed — `__tests__/fnb-pos-negative.spec.ts`, `fnb-inv-negative.spec.ts`, `fnb-labor-negative.spec.ts`.

**Closeout (2026-12-03 Stage1 residual close):** split modes + undo/long-press move, modifier CSV + portions, Garson/PrintJob, PWA+catalog cache, CRM phone shell, password `clock-session`, X print + e-Qaimə stub; hotel PAID closed-actions. Still **AC-FNB-STAGE1 🟡** (UAT unsigned). Prior deepen closeout stands. No Scaffold ✅ / Pilot. Gate/edition unchanged. `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 native handlers):** Public Nest handlers invoke the async wrapper. Health proof is `HealthController` in `__tests__/api-health.spec.ts`. Generated health route stays deleted. No new Scaffold ✅. Pilot field stays [ ]. Gate/edition unchanged. `fnb.yaml` untouched.

**Civil date labels (2026-10-30, controls 2026-10-31):** Buffet plan and forecast dates render `дд.мм.гггг` via `bakuDateDisplay`. Forecast, admin, page chrome, daily menu, and the calendar use kit `DatePicker`. Request bodies stay `YYYY-MM-DD`. No Scaffold ✅ / Pilot change.

---

## AC rollup

| AC ID | Intent (PRD) | Scaffold | Pilot-ready | Proof | Notes / COVERAGE |
|-------|--------------|----------|-------------|-------|------------------|
| AC-FNB-POS | POS floor + courses / KDS | ✅ | [ ] | `__tests__/fnb-pos-negative.spec.ts` | Negative: module gate 403; CLOSED ticket; hotel-folio pay block. **2026-11-06** LOCAL_CASHIER / Z-close assert `REVENUE_EVENT` before mutate (Platform AC-CP-CHANNELS second-pass) — does **not** reopen Scaffold ✅ |
| AC-FNB-INV | Recipe depletion / stock events | ✅ | [ ] | `__tests__/fnb-inv-negative.spec.ts` | Negative: stock off unless enabled; VOID lines excluded |
| AC-FNB-LABOR | Labor roster / PIN clock | ✅ | [ ] | `__tests__/fnb-labor-negative.spec.ts` | Negative: module gate; invalid PIN hash. **FNB-CEDVEL-01** weekly cədvəl and **FNB-CARD-01** access cards are separate SCREEN/API capabilities — they do **not** reopen this Scaffold ✅ |
| AC-FNB-CARD | Staff access card + PIN fallback | 🟡 | [ ] | ADR fnb-staff-access-card; `/pin` `/admin/roster`; `__tests__/fnb-access-card-parse.spec.ts` + `fnb-access-card-api.spec.ts`; UAT-SMOKE | **Out of BE rollup.** HMAC + last4; unknown/inactive/locked/duplicate negatives. UAT open — max 🟡 |
| AC-FNB-CEDVEL | Weekly staff cədvəl (WEEK_PERSON) | 🟡 | [ ] | ADR hotel-department-duty-schedules; `/admin/cedvel` (before Settings); COVERAGE FNB-CEDVEL-01; `fnb-rbac`; `__tests__/fnb-cedvel-catalog.spec.ts`; UAT-SMOKE FNB-CEDVEL-01 | **Out of BE rollup.** Click-cell + copy week; P2002-safe binding/week; settings collapsed; UAT open — max 🟡; PIN StaffRoster unchanged |
| AC-FNB-RBAC | Configurable role×permission matrix + custom roles (Variant A) | 🟡 | [ ] | `fnb-rbac` + `entity-matrix` + page inventory + role-name grep + staff-provision unknown; ADR fnb-domain-permissions-and-rbac; `/admin/access` entity grid, catalog v7 | **Out of BE rollup** until field UAT; do not flip Scaffold ✅ without Pilot evidence |
| AC-FNB-AUD | Mutation audit Layer A (HTTP belt) + Layer B enrich | 🟡 | [ ] | ADR era-mutation-audit-standard; FNB-AUD-01; kit belt + `/admin/audit`; **PR #250** Nest interceptor write inside tenant ALS (SHARED); Postgres integration persists `satelliteAuditLog` (`fnb-integration.yml`); CI fail-closed; Wave B PAY/DISCOUNT/ROOM_CHARGE/DEFER_HUB + PosShift; Wave E compound `(organizationId, createdAt)` | **Out of Scaffold BE rollup.** Belt + SCREEN + SHARED ALS + integration audit row; UAT open — max 🟡; hash-chain deferred. Does not darken BE ✅. |
| AC-FNB-STAGE1 | Stage 1 full web (fiscal route, multi-tender, EXTERNAL card, hub fiscal mirror, day-close) | 🟡 | [ ] | prompt v4; FNB-STAGE1-01; `__tests__/fiscal-route.spec.ts` + `fiscal-close-routes` + `external-card-no-bank-auth` + `closed-check-payment-actions`; hotel `settlement-pending-pay`; UAT-FNB-STAGE1 | **Out of Scaffold BE rollup.** Residual close landed (split/touch/PWA/Garson/portions/CRM/labor); UAT unsigned — **no Scaffold ✅**. Does not reopen AC-FNB-POS ✅ |

**Topology note (out of BE rollup):** F&B tenant roots carry `organizationId` + kit filter (CP-TENANT-01 API). Wave 3: login/SSO JWT org + `enterSatelliteTenant` + ops `requestOrganizationId()`. SHARED F&B pool still not an AC this edition — see Fnb-Acceptance-System.

**Edition / wave rollup (BE only)** = worst(Scaffold of in-scope ACs except AC-FNB-RBAC / AC-FNB-AUD / AC-FNB-CEDVEL / AC-FNB-STAGE1 / AC-FNB-CARD) → **✅**.  
Do not call this table «product readiness».

AC-FNB-RBAC is 🟡 (Variant A shipped; field UAT open) and stays **out of Scaffold BE rollup**.
AC-FNB-AUD is 🟡 (belt + `/admin/audit` SCREEN + Wave B money/shift Layer B + Wave E compound index; UAT open; hash-chain deferred) and stays **out of Scaffold BE rollup**.
AC-FNB-CEDVEL is 🟡 (WEEK_PERSON `/admin/cedvel`; UAT open) and stays **out of Scaffold BE rollup**.
AC-FNB-STAGE1 is 🟡 (Stage1 v4 API/SCREEN; residual engineering closed; UAT open) and stays **out of Scaffold BE rollup**.
AC-FNB-CARD is 🟡 (MSR/RFID + PIN fallback; no PRD AC sentence; UAT open) and stays **out of Scaffold BE rollup**.

### Residual register

| AC | Residual | Severity | Status |
|----|----------|----------|--------|
| Pilot lab / field | UAT signoff / customer | Out of BE plan | Owned by UI/lab plan |
| AC-FNB-STAGE1 | Signed UAT-FNB-STAGE1 + applied migrations; live CRM / e-Qaimə S2S / hotel kit fiscal deepen | Out of BE rollup | API/SCREEN until signoff; see `era-fnb-pos/doc/FNB-STAGE1-TODO.md` |
| (no TENANT AC) | SHARED F&B pool | Out of BE rollup | Wave 3 request tenant code; topology note only — not an AC this edition |
| AC-FNB-RBAC | Field UAT / SHOW | Out of BE rollup | SCREEN until signoff |
| (no AC) | Edition / hall preset / hotel mode split + owner upgrade (FNB-09 / FNB-10) | Out of BE rollup | API: unit tests `fnb-rbac.spec.ts` (edition resolve, preset clamp, metered kitchen; `hotelMode=false` on `fnb` stays `fnb`), orch `fnb-edition.service.spec.ts` + `kafe-foundation.spec.ts`; UAT step open |
| (no AC) | New web POS PR 1 (FNB-WEB-PR1) | Out of BE rollup | Spec §26 PR1 engineering partial; **no Scaffold ✅** (UAT open). Proof: `fnb-web-pr1.spec.ts`, `pin-clock-in.spec.ts`, integration two-org; ADR auto-open. Remainder §19 → PR 2+ |
| (no AC) | New web POS PR 2 (FNB-WEB-PR2) | Out of BE rollup | Spec §26 PR2 r3 + post-r3 + UX fixes — **no Scaffold ✅** (UAT unsigned; browser NOT RUN; void fired-line AuthZ deferred PR5). Proof: `ticket-batch-move-op.spec.ts` + `fnb-web-pr2.spec.ts` + `fnb-new-mode-ui-logic.spec.ts` + jest **273**; zero server total close; VOID manager PIN; kitchen-live close; classic void without body OK |
| (no AC) | Windows desktop 0.1.5 (FNB-DESKTOP-01) | Out of BE rollup | Same 2.1–2.4 scope as 0.1.4 plus **0.1.5** standalone auth (`login_parse_test.go`, `fnb-bff-login-standalone.spec.ts`) and release `wails3 generate bindings`. Hall Elektra/Classic unchanged. Negatives in `fnb-desktop-*` pos specs + Go tests. No PRD AC. UAT unsigned. Exe = release workflow only. **No Scaffold ✅**. Does not darken BE ✅ |
| (no AC) | Nafta hall till (FNB-HALL-01) | Out of BE rollup | `hallMode`, limit/ikram/move grants, fired-line void grant, two slip copies (day number, last 8, precheck, floor room charge), manager journal colors, X + handover. `/floor` defaults to Elektra; Classic stays switchable. Mode proof: `__tests__/pos-ui-mode.spec.ts`. **2026-12-29** table create re-review: autonumber; exact typed codes; route-scoped `TABLE_DUPLICATE`; approved single-POST grid placement; Elektra + `/floor/hall` + admin — **no Scaffold ✅** (bugfix deepen, not PRD AC). UAT FB-HALL-01 unsigned. Open: ikram vs house-use, void-closed binding, Naftani a-la-carte |
| (no AC) | Outlet capabilities + Elektra gate (FNB-09 deepen) | Out of BE rollup | Caps/shape on Outlet; `/select-outlet` with **visible API load errors**; **CP→F&B outlet materialize (3А)** (`commercial-outlets/upsert|sync`; CP delete → ops `active: false`; backfill skips retired `RESTAURANT` per row); SHARED bridge requires JWT org on staff APIs; kill invent `RESTAURANT`; Settings DELETE; nav `when` caps; negative: `OUTLET_RETIRED` / `OUTLET_NO_TILL`. Proof: `commercial-outlet-materialize.spec.ts`, `structure-delete-outlet.spec.ts`. **No Scaffold ✅** — UAT FB-OUTLET-01 open. ADR fnb-outlet-capabilities-and-gate · commercial-outlet-registry |
| (no AC) | Buffet Planner module (FNB-BUFFET-01) | Out of BE rollup | API/SCREEN only — **no Scaffold ✅** (no PRD AC row; UAT FB-5 unsigned; FIN-INV-SCOPE-01 open). Proof: route map + waste math + list aggregates + submodule deny in `__tests__/fnb-buffet-planner.spec.ts`; spawn factor `__tests__/fnb-buffet-production-factor.spec.ts`; playbook pass (PageHeader.actions, composition modal, nav collapse) · ADR fnb-buffet-planner |
| (no AC) | Buffet cost attribution (FNB-BUFFET-COST-01) | Out of BE rollup | Waves 1–6 + Phase A–D + chef-ready + playbook + Hotel/HR S2S peer fix — **no Scaffold ✅** (no PRD AC; punchlist/UAT open — not Pilot). Proof: hybrid-handoff + Settings Finance URL only · `__tests__/fnb-pms-bridge-url.spec.ts` · `__tests__/fnb-buffet-hr-workforce-org.spec.ts` · UAT/punchlist unsigned · SSOT [fnb-buffet-chef-ready-backlog.md](../adr/fnb-buffet-chef-ready-backlog.md) (C3 won't-do; C8 = future RBAC). Do not sell |
| AC-FNB-AUD | UAT for `/admin/audit` | Out of BE rollup | Wave B PAY/PosShift Layer B + Wave E compound index landed 2026-10-29; hash-chain deferred; FNB-AUD-01 API until UAT |
| AC-FNB-CARD | Signed UAT for `/pin` card swipe and `/admin/roster` bind | Out of BE rollup | HMAC + last4; negatives unknown/inactive/locked/duplicate in `__tests__/fnb-access-card-api.spec.ts`. No PRD AC. UAT open — **no Scaffold ✅**. Does not darken BE ✅ |

### Negative-path proof index

| Suite | AC |
|-------|----|
| `era-fnb-pos/__tests__/fnb-web-pr1.spec.ts` | FNB-WEB-PR1 auto-open race, PMS mock, dashboard 403, precheck outlet, pin schema — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-new-mode-ui-logic.spec.ts` | FNB-WEB-PR2 UX: zero `totalAzn`, VOID manager PIN codes — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-web-pr2.spec.ts` | FNB-WEB-PR2 diacritics, precheck `printerConfigured`, `parsePayFiscalUi`, optional void reason, outlet `shifts/open` — not Scaffold ✅ |
| `era-fnb-pos/__tests__/ticket-batch-move-op.spec.ts` | FNB-WEB-PR2 r3/post-r3: tx recalc, kitchen-live close, job `printerConfigured`, invalid qty, partial split, move hook — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pin-clock-in.spec.ts` | FNB-WEB-PR1 §16.2.1 roster/outlet clock — not Scaffold ✅ |
| `era-fnb-pos/__tests__/staff-roster-login.spec.ts` | FNB-WEB-PR1 login resolver — not Scaffold ✅ |
| `era-fnb-pos/__tests__/integration/fnb-shared-auth-tenant.integration.spec.ts` | FNB-WEB-PR1 SHARED tenant terminal/PIN (two orgs) — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pos-ui-mode.spec.ts` | (no AC) FNB-HALL-01 Elektra default + Classic kept — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pos-table-code.spec.ts` | (no AC) FNB-03 / FNB-HALL-01 table code families + grid bbox — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pos-table-create.spec.ts` | (no AC) autonumber, bulk skip, exact manual dup, table-route vs global P2002 — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pos-table-single-grid.spec.ts` | (no AC) approved single-POST grid slot — not Scaffold ✅ |
| `era-fnb-pos/__tests__/tables-admin-saving.spec.ts` | (no AC) FNB-03 admin save `busy` on create/edit + bulk — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pos-tables-permission.spec.ts` | (no AC) `TABLES_MANAGE` manager vs waiter — not Scaffold ✅ |
| `apps/era-fnb-desktop/frontend/src/ui/posUiMode.spec.ts` | (no AC) FNB-DESKTOP-01 Elektra default — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-desktop-device.spec.ts` | (no AC) FNB-DESKTOP-01 — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-desktop-pay.spec.ts` | (no AC) FNB-DESKTOP-01 pay/refund/signature negatives — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-desktop-kitchen.spec.ts` | (no AC) FNB-DESKTOP-01 kitchen route negatives — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-desktop-shift.spec.ts` | (no AC) FNB-DESKTOP-01 X sales and drawer math — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-pos-negative.spec.ts` | AC-FNB-POS |
| `era-fnb-pos/__tests__/fiscal-route.spec.ts` | AC-FNB-STAGE1 |
| `era-fnb-pos/__tests__/fiscal-close-routes.spec.ts` | AC-FNB-STAGE1 |
| `era-fnb-pos/__tests__/external-card-no-bank-auth.spec.ts` | AC-FNB-STAGE1 |
| `era-fnb-pos/__tests__/closed-check-payment-actions.spec.ts` | AC-FNB-STAGE1 |
| `era-hotel-pms/__tests__/settlement-pending-pay.spec.ts` | AC-FNB-STAGE1 / HOT-CASH-02 F6.H |
| `era-fnb-pos/__tests__/fnb-inv-negative.spec.ts` | AC-FNB-INV |
| `era-fnb-pos/__tests__/fnb-labor-negative.spec.ts` | AC-FNB-LABOR |
| `era-fnb-pos/__tests__/fnb-access-card-parse.spec.ts` | AC-FNB-CARD parser Track 1/2/3, RFID, RU layout — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-access-card-api.spec.ts` | AC-FNB-CARD unknown/inactive/locked/duplicate/revoke — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-rbac.spec.ts` | AC-FNB-RBAC |
| `era-fnb-pos/__tests__/fnb-page-route-inventory.spec.ts` | AC-FNB-RBAC |
| `era-fnb-pos/__tests__/fnb-rbac-role-name-grep.spec.ts` | AC-FNB-RBAC |
| `era-fnb-pos/__tests__/staff-provision.spec.ts` | AC-FNB-RBAC (unknown role) |
| `era-fnb-pos/__tests__/fnb-buffet-planner.spec.ts` | FNB-BUFFET-01 (capability; out of AC rollup) |
| `era-fnb-pos/__tests__/fnb-buffet-production-factor.spec.ts` | FNB-BUFFET-01 spawn factor math (out of AC rollup) |
| `era-fnb-pos/__tests__/fnb-buffet-hybrid-handoff.spec.ts` | FNB-BUFFET-COST-01 Phase A handoff + chef-ready staff/COGS (out of AC rollup) |
| `era-fnb-pos/__tests__/fnb-buffet-finance-unit-cogs.spec.ts` | FNB-BUFFET-COST-01 chef-ready A1 Finance unit COGS map (out of AC rollup) |
| `era-fnb-pos/__tests__/fnb-buffet-forecast-pack.spec.ts` | FNB-BUFFET-COST-01 Wave 6 + Phase B band/SKU guards (out of AC rollup) |
| `era-fnb-pos/__tests__/fnb-buffet-comp-attribution.spec.ts` | FNB-BUFFET-COST-01 Wave 4 (out of AC rollup) |
| `era-fnb-pos/__tests__/fnb-buffet-cost-settings.spec.ts` | FNB-BUFFET-COST-01 Wave 1 (out of AC rollup) |
| `era-finance-core/apps/api/__tests__/buffet-food-cost-run.math.spec.ts` | FNB-BUFFET-COST-01 Wave 5 (out of AC rollup) |
| `era-finance-core/apps/api/__tests__/outlet-budget-run.math.spec.ts` | FNB-BUFFET-COST-01 Wave 6 (out of AC rollup) |
| `era-fnb-pos/__tests__/commercial-outlet-materialize.spec.ts` | (no AC) FNB-09 CP→F&B upsert/sync + batch skip `RESTAURANT` — not Scaffold ✅ |
| `era-orchestrator/apps/api/src/structure/structure-delete-outlet.spec.ts` | (no AC) FNB-09 CP outlet delete → F&B ops deactivate — not Scaffold ✅ |
