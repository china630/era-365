# F&B — Implementation Matrix (AC / Scaffold BE)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.2  
**Not readiness:** for sell/show/UI use [`Fnb-Product-Readiness-Matrix.md`](./Fnb-Product-Readiness-Matrix.md)  
**Coverage facts:** [`COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md)

**Legend:** Scaffold ✅ / 🟡 / `[ ]` · Pilot-ready `[x]` / `[ ]` / ⏸  
**Scaffold ✅** only with PRD wording + negative path + no Critical residual + not field-intent.

**Closeout (2026-12-31 PR #285 FNB-WEB-PR6A head `33e88536b`, checklist 1–6):** §28.3.5 fix — missing orch row → **LEGACY_PAY**/**DISABLED** (`stock-write-off-timing.service.ts`); explicit **DEFAULT** = new-connection rules only; admin effective timing i18n; §28.3.6 orch pending next Baku day unchanged. **No Scaffold ✅** / **🟡** (ADR **Proposed**). Proof: `fnb-stock-writeoff-timing.service.spec.ts` + stock write-off jest/Postgres + hotel gate + browser admin (Nest+PG prod). CI **33/33**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #285 FNB-WEB-PR6A post-merge `master`):** Spec §28 / ADR 25.7 — stock write-off queue, orch policy, hotel NA F&B gate + day-document merge. Merge `origin/master` (PR #281 on trunk). **No Scaffold ✅** / **🟡**. Gate/Pilot/`fnb.yaml` untouched.

**Closeout (2026-12-30 PR #273 merged `master` `6125f74cf`, checklist 1–6 post-merge):** FNB-WEB-PR5 (+ PR4/#243 on branch) landed on `master`; COVERAGE actors unchanged — engineering **🟡** / **No Scaffold ✅** (signed UAT **19.13** open). Reproof on `master`: jest **352** + integration **41**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #281 FNB-WEB-PR6 head `b950564fb4`, checklist 1–6):** Merge `origin/master`; COVERAGE actors (`tickets.move` read + manager queue path, merge preview foreign `totalAzn`); type/build fix on closeout commit. **No Scaffold ✅** / **🟡** (engineering §22 / ADR 25.2 **Proposed**; negatives: pay/fiscal, `propertyCode`, `TARGET_SHIFT_STALE`, org isolation, idempotency, concurrent approve **409**, preview service %, `kitchenOriginOutletId`). Proof: jest **356** + integration **52** + `npm run build`; owner + waiter browser E2E (unsigned); CI `satellite (era-fnb-pos)` PASS. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #274 FNB-WEB-PR4 head `d4ab6df5a`, checklist 1–6):** **1)** `docs/coverage/fnb.md` `FNB-WEB-PR4` proof head + jest **346**. **2)** IM/PRM rows 🟡 **no Scaffold ✅** (no PRD AC). **3)** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot `[ ]` / rollup **🟡**. **4)** Sprint `S-WEB-PR4`; `fnb.yaml` + sell claim untouched. **5)** `check:acceptance` + `:strict` PASS. **6)** `era-readiness-matrix` N/A. Merge `origin/master` `a8dd89f41` (doc-only conflicts); CI **30/30** on `d4ab6df5a`. Browser UAT not re-run post-merge.

**Closeout (2026-12-30 PR #273 FNB-WEB-PR5 verify `3e5c0dced` / head `1f87deba7`, checklist 1–6):** Merge `origin/master` (#274 PR4, #243 unified auth). PR5 queue + atomic approve+execute; `#243` roster ids on author/decider/PIN verify; period check card `managerRequestHistory` (PR4 §12.3.7 wire). **No Scaffold ✅** / tracker **🟡**. Proof: jest **352** + integration **41**; CI **30/30**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #274 FNB-WEB-PR4 round-3 head `9a12cfa4c`, checklist 1–6):** COVERAGE `FNB-WEB-PR4` actors refreshed; round-3 blockers (single dashboard fetch, classic in-house array vs opt-in 503, checks Date + line-op card history, report-outlet open tickets, slug-only 409). **No Scaffold ✅** / tracker **🟡**. Proof: jest **340** + Postgres integration **31** + controller HTTP integration + `nest:load-check`; CI required green on `9a12cfa4c`. Browser UAT az/ru (PR #274 attachments). Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #274 FNB-WEB-PR4 round-2 acceptance `1489944ec`, checklist 1–6):** Spec PR4 period checks/dashboard/guest/public menu + print status; round-2 review blockers (outlet default, partial-move revenue, CSV hardening, `publicSlug`, PMS unavailable, integration). **No Scaffold ✅** / tracker **🟡** (no PRD AC; negatives in pure/integration + PIN/outlet guards). Proof: jest **316** + Postgres `pr4-period-reports.integration.spec.ts` + `nest:load-check` + `lint:design-tokens` (MODAL_INPUT_CLASS). Browser UAT cloud artifacts — unsigned field proof. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.
**Closeout (2026-12-30 PR #273 FNB-WEB-PR5 `e501fd372`, checklist 1–6):** COVERAGE/IM/PRM/Sprint/UI board; atomic approve+execute; integration **23** + jest **342**; real orch E2E (on-spot PIN + bell); merge `master` #271/#275. **No Scaffold ✅** / tracker **🟡**. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A. Gate/Pilot/`fnb.yaml` untouched.
**Closeout (2026-12-30 PR #273 FNB-WEB-PR5 gaps, merge `origin/master` #271):** Atomic approve+execute; integration rollback/concurrent + HTTP cross-outlet PIN; desktop manager guards; real orchestrator E2E PIN+bell (PR report). **No Scaffold ✅** / tracker **🟡**. Gate/Pilot/`fnb.yaml` untouched.
**Closeout (2026-12-30 PR #273 FNB-WEB-PR5 `eadbd766a`, checklist 1–6):** Merge `origin/master` (#267 desktop + trunk). Spec PR5 — queue + **`ManagerApprovalProvider`** + i18n guard toasts (`7ef3fcf46`); browser lab E2E az/ru on Nest+Postgres (artifacts, not signed UAT). **No Scaffold ✅** / tracker **🟡**. Proof: jest **341**, integration **19**, CI **30/30**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.


**Closeout (2026-12-30 orchestrator PR #271 follow-up, merge `master` #257 + `StructureInternalController`):** Orchestrator only: `v1/internal/structure/*` `@Public()` + HTTP guard (sync-fnb deploy checklist + F&B/retail `outlets/upsert` callers). Prior boot cycle + workforce FNB internal fix unchanged. Tracker **🟡**; **no Scaffold ✅**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 orchestrator PR #271 `e586f17a4`, orch side of FNB-WEB-PR1A):** No F&B app diff — orchestrator only: compiled boot cycle fix + `v1/internal/workforce/fnb/*` `@Public()` service-token routing. Tracker row (no AC) unchanged 🟡; **no Scaffold ✅**; does not reopen AC-FNB-LABOR ✅. Gate/Pilot/`fnb.yaml` untouched. COVERAGE `fnb.md` + `orchestrator.md` CP-WF-FNB-OUTLET-01. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #267 FNB-DESKTOP PR 1б review r5 B1 + checklist 1–6):** **1)** `docs/coverage/fnb.md` `FNB-DESKTOP-01` r5 actors/proof. **2)** IM 🟡 **no Scaffold ✅** (engineering B1, UAT unsigned). **3)** PRM Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot `[ ]` / rollup **🟡**. **4)** Sprint S-DESKTOP `[~]`; UI board **SCREEN**; `fnb.yaml` untouched. **5)** `check:acceptance` + `:strict` PASS. **6)** `era-readiness-matrix` N/A. Stable restore poll `reload` ref + backoff; vitest `useStaffRestorePolling.spec.ts`, `shellRestoreBackoff.spec.tsx`.

**Closeout (2026-12-30 PR #267 merge `master` + r2, checklist 1–6):** Merge `origin/master` (#256 FNB-WEB-PR3 server kitchen fire + desktop 0.2.0 relay). COVERAGE combines `FNB-DESKTOP-01` 0.2.0 + PR 1б r2. **No Scaffold ✅**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #262 review R4 `1106f5fa5` + `8f3172b90`, checklist 1–6):** Chore: restore `master` finance lockfile + orch Prisma generated artifacts (merge drift); daily-menu outlet `MODAL_INPUT_CLASS` (`lint:design-tokens` baseline). **No Scaffold ✅** / no behavioural change. Proof: fnb jest **330**, `nest:load-check`, `tsc`, build. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #262 review R3 merge `master` `ce11c7992`):** Merge #258 PR1A + #256/#257 + outlet-scoped PLU (#262): union ticket imports + PIN outlet guards; catalog snapshot required `outletId` + PIN `assertPinSessionOutletAccess`; new POS `outletCode` + scoped menu/catalog fetch preserved. **No Scaffold ✅**. Proof: full fnb jest + `catalog-snapshot-outlet.spec.ts` + `nest:load-check`. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #262 review R2 `97c02eb3e`):** Restore `describeRouteError` final fallback to 500 without generic `code` passthrough (Prisma P2002 master behavior); keep explicit `OUTLET_*`, `DAILY_MENU_ITEM_OUTLET`, `PLU_WRONG_OUTLET`, `TABLE_OUTLET_MISMATCH`, `FnbPluWrongOutletError`. Doc naming: **new POS** (not legacy component name) in PR-touched prose. **No Scaffold ✅**. Proof: `pos-table-create.spec.ts` P2002 case + full fnb jest 265. BE rollup stays ✅. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #262 review R1 `1834e1243`):** FNB-03 deepen — outlet-scoped till PLU (`menu-item-plu-resolve`, `ERA_OUTLET_SCOPED_PLU_V1`); negatives `PLU_WRONG_OUTLET`, `TABLE_OUTLET_MISMATCH`, `DAILY_MENU_ITEM_OUTLET`; offline IndexedDB v3 shared; new POS `outletCode` on ticket create; classic/new POS menu follows ticket outlet; daily board outlet filter; desktop 0.1.5 unbound catalog fallback + idempotent addLine before outlet mismatch. **No Scaffold ✅** (engineering / ADR deepen, no PRD AC sentence). Proof: `fnb-outlet-scoped-plu.spec.ts`, `offline-idb-compat.spec.ts`, `desktop-catalog-outlet.spec.ts`, `fnb-daily-menu-outlet.spec.ts`, `fnb-desktop-addline-idempotent.spec.ts`, `fnb-ticket-table-outlet.spec.ts`, `fnb-public-menu-outlet-plu.spec.ts`. UAT multi-outlet duplicate PLU unsigned. BE rollup stays ✅. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.
**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review r10, checklist 1–6):** Exclude `scripts/fnb-nest-load-check.ts` from app `tsconfig.json` (regression r9: script import pulled `nest/` into Next `tsc`/build). **No Scaffold ✅** / tracker **🟡**. Proof: `tsc --noEmit` + `npm run build` + `nest:load-check` PASS. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review r9, checklist 1–6):** Nest `fire-course` duplicate `ticket` boot fix; new-mode unsent kitchen fire **blocks** hall/menu/outlet nav on **400** (e.g. `KITCHEN_DELIVERY_UNSET`); shared `capsFromProfile` (`outlet-cap-flags.ts`); print-queue menu requires `SCREEN_WAITER_KITCHEN`; `PinOutletSwitch` truncate via `NewModeHeader` only; CI `nest:load-check`. **No Scaffold ✅** / tracker **🟡**. Proof: `unsent-leave-flow.spec.ts` + updated kitchen-print-menu + jest **310** + integration **17** + `nest:load-check`. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review r8 `4a9315996`, checklist 1–6):** PIN **`PinOutletSwitch`** in new header (unsent prompt before switch on order); ⋮ menu **`/garson`**, **`/kds`**, **`/print-queue`** (caps/module/perms per shell). COVERAGE/IM/PRM/Sprint/UI board + module map. **No Scaffold ✅** / tracker **🟡**. Proof: `new-mode-kitchen-print-menu.spec.ts` + `pin-outlet-unsent-guard.spec.ts` + jest **306**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 merge `master` `27c89be2a`, checklist 1–6):** Post-review merge integrates #256 (PrintJob relay precheck) + #258 (`denyPinOutletAccess` on `shifts/open`); conflict keeps new-mode shell + #256 `tickets__id_precheck` create path; `webPrecheckPrinterConfiguredFromJob` on created job; VOID `return applyLineOp`; ADR `fnb-staff-multi-outlet-access` **Accepted**. COVERAGE `FNB-WEB-PR2` actors; IM/PRM/Sprint/UI board; tracker row **🟡** / **No Scaffold ✅**. Negatives: job relay gate + PIN outlet on shift read (inherits #258). Proof: jest **300** + integration **17**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 UX `39ab528d5`):** new-mode Elektra — `ticketTotalAznFromTicket` respects server **0** (İkram-only close via panel, no `/pay`); VOID `requiresManager` → `ManagerPinModal` (`line-op-manager-pin`, FnbApiError.body); batch İkram reason labels + PIN `onSubmit` return. **No Scaffold ✅**. Proof: `fnb-new-mode-ui-logic.spec.ts` + jest **273**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 post-r3 `7f4397d36`):** NO-GO remediation — kitchen-live empty-source close (İkram/Zayi stay open); line-op dialog reset on open; split copies modifiers + schedule fields; invalid qty **400**; `webPrecheckPrinterConfiguredFromJob` (job relay only); classic `discountAzn` row; batch İkram/Zayi PIN → `ManagerPinModal`. **No Scaffold ✅** (spec wave; browser UAT unsigned). Proof: `ticket-batch-move-op.spec.ts` (kitchen close, job precheck, invalid qty) + jest **268**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review r3 `e9c5199d1`):** r3 NO-GO: move/op **transaction client** for totals + empty-source close; `TicketMoveError` codes; partial qty line split; relay-only `printerConfigured`; batch per-item permissions + outlet guard + per-line audit; discount **amount** API + modal; manager PIN lockout + PinPad. **No Scaffold ✅** (spec wave; browser UAT unsigned; void AuthZ 11.6.4 still PR5). Proof: `ticket-batch-move-op.spec.ts` + `fnb-web-pr2.spec.ts` + jest **263**; `lint:design-tokens` PASS. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review r2 `74d360076`):** r2 NO-GO remediation: batch line op/move in single Prisma tx; void `reason` optional server; outlet-scoped `GET /api/shifts/open`; precheck `printerConfigured` + browser print gate; pay response `fiscal.skipReason`; new-mode unsent/PIN/card confirm modals; order-grid diacritic search; line notes PATCH. **No Scaffold ✅** (spec wave; browser UAT unsigned; discount sum API still %; void permission PR5). Proof: `fnb-web-pr2.spec.ts` (precheck/printer, fiscal parse, void/shift grep) + fnb jest 256; `lint:design-tokens` PASS. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review `42d6b81e7`):** Spec §26 PR2 engineering deepen (new mode `/floor`): line ⋮ ops, ikram/zayi + move-lines modals, hall ticket picker, pay/cash UX partial §14, auto-shift float UI + `canRaiseAutoOpeningCash`, `POST /api/shifts/open` fiscal live (`eraFiscalLiveEnabled`), void ticket `reason`, precheck browser print isolation. **No Scaffold ✅** (no PRD AC — spec wave; UAT unsigned; pay fiscal result partial). Proof: `fnb-web-pr2.spec.ts` (diacritics, precheck gate, shifts_open import). BE rollup unchanged. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.
**Closeout (2026-12-30 PR #256 merge master `42d69643e`, checklist 1–6):** Merge `origin/master` `91a8b154` (PR #258 FNB-WEB-PR1A on trunk). Conflict resolution kept PR3 `listPrintJobsForSession` + applied #258 PIN outlet guards on fire/waiter/print Nest routes; RBAC catalog **v10** merges `screen:waiter_kitchen` + `staff.outlets.manage`. Migrations `staff_outlet_access` + `outlet_commercial_registry_code` deploy on integration baseline. Negatives: PIN `OUTLET_REQUIRED` / ticket outlet 403 on cross-outlet fire/print/waiter. **No Scaffold ✅** (engineering merge — UAT unsigned). BE rollup unchanged ✅. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #256 r6 `a2b6783ee`, checklist 1–6):** Review `review-256-r6` pass; merge `master` `efe7c0358` (#260/#261); ADR `era-fnb-server-kitchen-fire` **Accepted** (2026-12-30). **No Scaffold ✅** (UAT unsigned). BE rollup unchanged ✅. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #256 r5 `f0f26b0de`, checklist 1–6):** Review `review-256-r5` — monotonic `relayDeliverySeq` (no reset on scheduled auto-requeue); desktop `printer_unreachable` only before any bytes sent; config/partial/spooler → `print_outcome_unknown` (not auto-retried). Proof: integration seq 1…6, `service_relay_pull_test.go`, Go `relayPrintOutcome`. **No Scaffold ✅** (engineering/review fix — no PRD AC + signed browser UAT). BE rollup unchanged ✅. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #256 r4 `ea771f796`, checklist 1–6):** §23.3.8 auto-retry only `printer_unreachable` + `nextAutoRetryAt`; desktop relay `deliverySeq`/`outcome` ack; migration `20261230250000`. Prior review items (`87af826a7`) unchanged. **No Scaffold ✅** (no PRD AC + signed browser UAT). Proof below. BE rollup unchanged ✅. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #256 FNB-WEB-PR3 review `87af826a7`, checklist 1–6):** Blocked-fire idempotency; §23.3.1a `20261230240000`; precheck `printerConfigured`; print-queue i18n; `print.relay` guard; ADR/release notes 0.2.0 encoding. **No Scaffold ✅**. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #258 gitleaks hygiene `8895135a2`):** Rename `PENDING_ORCH_SYNC_SETTING` fnSetting registry id (SAST gitleaks false positive on `*_SETTING_KEY`). No Scaffold/Gate/Sell change.

**Closeout (2026-12-30 PR #258 FNB-WEB-PR1A r8 acceptance `62c99799c`):** Checklist 1–6 — COVERAGE proof note on `FNB-WEB-PR1A`; IM negative index unchanged scope; **no Scaffold ✅** / Gate/Pilot/edition/`fnb.yaml` unchanged. CI hygiene only: `labor-roster-outlet.integration.spec.ts` avoids gitleaks generic-api-key + `secrets:scan` PIN literals (no app change). `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #258 FNB-WEB-PR1A r7 acceptance `2e465e181`):** Checklist 1–6 — COVERAGE `fnb.md` FNB-WEB-PR1A API/OpsUI actors + proof index; IM/PRM 🟡 (no Scaffold ✅); UI board r7 changelog; Gate/Pilot/edition/`fnb.yaml` unchanged. Roster POST **pre-write** `staff.outlets.manage` + actor; CP 403 rolls back projection, never elevated pending; backfill `cp_revision` write-back. Negatives: roster 403 leaves DB, outage pending + flush preserves actor, `ORCH_REVISION_NEWER` retry. Proof: `labor-roster-outlet.integration.spec.ts`. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #258 FNB-WEB-PR1A r6 `e14bdc7af`):** ERA acceptance closeout — COVERAGE/IM/PRM/Sprint/UI board + ADR synced; negatives listed on tracker row. **No Scaffold ✅**. Gate/Pilot/Sell / `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #258 FNB-WEB-PR1A r5 `3d550f538`):** Review r5: PIN guard honors **query/body/stream `outletId`** (reports bypass fix); prefixes sales/catalog/print/delivery/offline/reservations + PIN-scoped reads; static Nest route scan; bulk **disabled** codes in CP replace; roster `ensureStaffOutletProjection` → **full-set** orch sync + pending queue (not single-outlet wipe); orch `UserRole.OWNER` + backfill `cpRevision` batch typing. Negatives: query-outlet 403, `OUTLET_REQUIRED`, orch-down pending. **No Scaffold ✅** (UAT unsigned). AC-FNB-LABOR ✅ unchanged. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #258 FNB-WEB-PR1A r4 `234773878`):** Review r3/r4 + prod SHARED materialize: backfill ALS per org; idempotent orch backfill; bulk actor + disabled assignments; §27.3.2–3 roster outlet tab; central PIN outlet guard + static test; open-check staff warning + confirm; `runInS2SRequestTenant` on `commercial-outlets/upsert|sync`; orch `structure-internal` `assertMatchingServiceToken`; orch integration job + Postgres service in CI. Negatives: org-unbound backfill, header/body org mismatch, actor required, orch revision newer, PIN guard on ticket/outlet routes. **No Scaffold ✅** (UAT unsigned; Playwright roster not run). AC-FNB-LABOR ✅ unchanged. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #258 FNB-WEB-PR1A r2 `bd3ef9ea6`):** Superseded for scope proof by r4 above (r2 revocation/backfill baseline).

**Closeout (2026-12-30 PR #258 FNB-WEB-PR1A r1 `14c20ed18`):** Initial multi-outlet wave; superseded for sync/backfill proof by r2 above.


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

**Closeout (2026-12-31 PR #287 fiscal queue tenant):** COVERAGE FNB-02 API note; orch pool `industry_fnb_pos`; per-org drain ALS. FNB-02 stays STUB. AC-*-TENANT 🟡. No Scaffold ✅. Gate/Pilot/`fnb.yaml` untouched. `check:acceptance` + `:strict`. `era-readiness-matrix` N/A.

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
| (no AC) | New web POS PR 2 (FNB-WEB-PR2) | Out of BE rollup | Spec §26 PR2 r3 + post-r3 + UX + merge `27c89be2a` (#256 job precheck relay, #258 shift outlet guard) — **🟡** / **No Scaffold ✅** (UAT unsigned; browser NOT RUN; check-void 11.6.4 → FNB-WEB-PR5). Proof: `ticket-batch-move-op.spec.ts` + `fnb-web-pr2.spec.ts` + `fnb-new-mode-ui-logic.spec.ts` + `unsent-leave-flow.spec.ts` + jest **313** + integration **17** + `nest:load-check`; PIN outlet switch + overflow kitchen/print; failed unsent fire blocks nav; zero server total close; VOID manager PIN; kitchen-live close; classic void without body OK |
| (no AC) | New web POS PR 5 approvals (FNB-WEB-PR5) | Out of BE rollup | Spec §21 / ADR 25.1 **Proposed**; merged `master` #273 `6125f74cf`. Queue + login+PIN + execute-on-approve (`executorStaffCode` from verified manager); UI provider/modals; bell+printer header; desktop sync guards; ticket history API for period card. **🟡** / **No Scaffold ✅**. Negatives: concurrent decide **409**, failed execute rollback, HTTP PIN `OUTLET_MISMATCH`, pending pay guard, ticket history roster labels. Proof: `manager-operation-types.spec.ts` + `manager-request-guards.spec.ts` + `integration/manager-requests*.integration.spec.ts`; jest **352** · integration **41** |
| (no AC) | New web POS PR 6a stock write-off (FNB-WEB-PR6A) | Out of BE rollup | Spec §28 / ADR 25.7 **Proposed** — orch policy + **§28.3.6** pending next Baku day; **§28.3.5** no orch row → `LEGACY_PAY`/`DISABLED` (`stock-write-off-timing.service.ts`); explicit **DEFAULT** → §28.3.1 only; F&B queue/admin + hotel NA §28.4; no `line-*` on pay. **🟡** / **No Scaffold ✅**. Negatives: void/refund review, retry, idempotency, tenant, pre-policy no auto-NA. Proof `fnb-stock-writeoff-timing.service.spec.ts` + integration; PR #285 `33e88536b` |
| (no AC) | New web POS PR 6 cross-outlet (FNB-WEB-PR6) | Out of BE rollup | Spec §22 / ADR 25.2 **Proposed** — `executeOutletTransfer`, `kitchenOriginOutletId`, manager `TRANSFER_OUTLET_*`, transfer-target APIs (`TICKETS_MOVE` **or** `transfer_outlets` on read); **новый** UI merge preview sums foreign target `totalAzn`; classic/desktop server contract unchanged. **🟡** / **No Scaffold ✅** (signed UAT open; owner + waiter move-only manager-queue browser E2E — **not SHOW**). Negatives: pay/fiscal block, org isolation, `TARGET_SHIFT_STALE`, `propertyCode` mismatch, idempotency replay, manager concurrent approve **409**, preview service recalculation. Proof: `ticket-outlet-transfer.pure.spec.ts` + `ticket-outlet-transfer.integration.spec.ts` + `fnb-inv-negative`; jest **356** + integration **52**; head `b950564fb4` |
| (no AC) | New web POS PR 3 kitchen/print (FNB-WEB-PR3) | Out of BE rollup | Spec §23 + ADR (**Accepted** 2026-12-30); `a2b6783ee` r6 merge master + review pass; `f0f26b0de` r5 monotonic `relayDeliverySeq` + strict desktop outcomes; `ea771f796` §23.3.8 eligible-only auto-retry; `87af826a7` idempotency/precheck/i18n. **🟡** / **No Scaffold ✅**. Residual: signed browser UAT with real auth |
| (no AC) | New web POS PR 4 period reports (FNB-WEB-PR4) | Out of BE rollup | Spec §12.3 + §24; R3 `d4ab6df5a` + trunk `6125f74cf` (13-col Date, single dashboard fetch, classic in-house array, `includeUnavailable=1` 503, line-op confirmations + **`managerRequestHistory`** on ticket detail). Negatives: `screen:sales` deny · org isolation · PIN outlet **403** · slug **409** · partial-move CLOSED revenue · print-job PATCH. **🟡** / **No Scaffold ✅** — PR browser UAT unsigned |
| (no AC) | Multi-outlet staff PR 1а (FNB-WEB-PR1A) | Out of BE rollup | Spec §25.6/§27; r7: roster POST **pre-write** outlet guard + CP rollback; backfill `cp_revision` normalize; pending actor (no elevated on CP 403); r6 orch gated + `fnbRevisionAtQueue` + `ORCH_REVISION_NEWER`; §27.5 route scan + org-wide exempts; reports JWT fallback; r4–r5 S2S/backfill/UI/bulk/query-outlet. Negatives: roster 403 unchanged DB, blind elevated blocked, orch-down pending, revision skip/newer, PIN guard CI fail, `OUTLET_REQUIRED`. **No Scaffold ✅** (🟡 engineering) — UAT unsigned; does not darken AC-FNB-LABOR ✅ |
| (no AC) | Windows desktop 0.1.5 (FNB-DESKTOP-01) | Out of BE rollup | Same 2.1–2.4 scope as 0.1.4 plus **0.1.5** standalone auth (`login_parse_test.go`, `fnb-bff-login-standalone.spec.ts`) and release `wails3 generate bindings`. Hall Elektra/Classic unchanged. Negatives in `fnb-desktop-*` pos specs + Go tests. No PRD AC. UAT unsigned. Exe = release workflow only. **No Scaffold ✅**. Does not darken BE ✅ |
| (no AC) | Nafta hall till (FNB-HALL-01) | Out of BE rollup | `hallMode`, limit/ikram/move grants, fired-line void grant, two slip copies (day number, last 8, precheck, floor room charge), manager journal colors, X + handover. `/floor` defaults to Elektra; Classic stays switchable. Mode proof: `__tests__/pos-ui-mode.spec.ts`. **2026-12-29** table create re-review: autonumber; exact typed codes; route-scoped `TABLE_DUPLICATE`; approved single-POST grid placement; Elektra + `/floor/hall` + admin — **no Scaffold ✅** (bugfix deepen, not PRD AC). UAT FB-HALL-01 unsigned. Open: ikram vs house-use, void-closed binding, Naftani a-la-carte |

| (no AC) | Outlet-scoped till PLU + till menu (FNB-03 deepen, PR #262) | Out of BE rollup | Resolver per `category.outletId`; legacy line reuse by `menuItemId`; admin `GET /api/menu` unfiltered without `outletCode`; till/classic/new POS + offline catalog scoped; daily board rejects foreign item ids; desktop bound vs unbound catalog; merge `master` keeps PR1A PIN guards + outlet-scoped `GET /api/catalog/snapshot`. Negatives: `PLU_WRONG_OUTLET`, `TABLE_OUTLET_MISMATCH`, `DAILY_MENU_ITEM_OUTLET`, PIN snapshot 403. **No Scaffold ✅** (no PRD AC). Proof: `fnb-outlet-scoped-plu.spec.ts` + `catalog-snapshot-outlet.spec.ts` + review R1 suites. UAT duplicate PLU unsigned |
| (no AC) | Outlet capabilities + Elektra gate (FNB-09 deepen) | Out of BE rollup | Caps/shape on Outlet; `/select-outlet` with **visible API load errors**; **CP→F&B outlet materialize (3А)** — r4 `runInS2SRequestTenant` on internal upsert/sync (fixes SHARED `SATELLITE_ORG_UNBOUND`); CP delete → ops `active: false`; backfill skips retired `RESTAURANT` per row; SHARED bridge requires JWT org on staff APIs; kill invent `RESTAURANT`; Settings DELETE; nav `when` caps; negatives: `OUTLET_RETIRED` / `OUTLET_NO_TILL` + **SHARED upsert integration**. Proof: `commercial-outlet-materialize.spec.ts`, `fnb-session-request-tenant.spec.ts`, `integration/commercial-outlets-upsert.shared.integration.spec.ts`, `structure-delete-outlet.spec.ts`, orch `structure-internal.controller.spec.ts`. **No Scaffold ✅** — UAT FB-OUTLET-01 open. ADR fnb-outlet-capabilities-and-gate · commercial-outlet-registry |

| (no AC) | Buffet Planner module (FNB-BUFFET-01) | Out of BE rollup | API/SCREEN only — **no Scaffold ✅** (no PRD AC row; UAT FB-5 unsigned; FIN-INV-SCOPE-01 open). Proof: route map + waste math + list aggregates + submodule deny in `__tests__/fnb-buffet-planner.spec.ts`; spawn factor `__tests__/fnb-buffet-production-factor.spec.ts`; playbook pass (PageHeader.actions, composition modal, nav collapse) · ADR fnb-buffet-planner |
| (no AC) | Buffet cost attribution (FNB-BUFFET-COST-01) | Out of BE rollup | Waves 1–6 + Phase A–D + chef-ready + playbook + Hotel/HR S2S peer fix — **no Scaffold ✅** (no PRD AC; punchlist/UAT open — not Pilot). Proof: hybrid-handoff + Settings Finance URL only · `__tests__/fnb-pms-bridge-url.spec.ts` · `__tests__/fnb-buffet-hr-workforce-org.spec.ts` · UAT/punchlist unsigned · SSOT [fnb-buffet-chef-ready-backlog.md](../adr/fnb/common/fnb-buffet-chef-ready-backlog.md) (C3 won't-do; C8 = future RBAC). Do not sell |
| AC-FNB-AUD | UAT for `/admin/audit` | Out of BE rollup | Wave B PAY/PosShift Layer B + Wave E compound index landed 2026-10-29; hash-chain deferred; FNB-AUD-01 API until UAT |
| AC-FNB-CARD | Signed UAT for `/pin` card swipe and `/admin/roster` bind | Out of BE rollup | HMAC + last4; negatives unknown/inactive/locked/duplicate in `__tests__/fnb-access-card-api.spec.ts`. No PRD AC. UAT open — **no Scaffold ✅**. Does not darken BE ✅ |

### Negative-path proof index

| Suite | AC |
|-------|----|
| `era-fnb-pos/__tests__/fnb-web-pr1.spec.ts` | FNB-WEB-PR1 auto-open race, PMS mock, dashboard 403, precheck outlet, pin schema — not Scaffold ✅ |
| `era-fnb-pos/__tests__/manager-operation-types.spec.ts` | FNB-WEB-PR5: operation→permission map; İkram/Zayi always need manager PIN — not Scaffold ✅ |
| `era-fnb-pos/__tests__/manager-request-guards.spec.ts` | FNB-WEB-PR5: pending blocks pay/close + guard codes — not Scaffold ✅ |
| `era-fnb-pos/__tests__/integration/manager-requests.integration.spec.ts` | FNB-WEB-PR5: rollback approve, concurrent **409**, IKRAM approve, pay guard, ticket queue history labels — not Scaffold ✅ |
| `era-fnb-pos/__tests__/integration/manager-requests-http.integration.spec.ts` | FNB-WEB-PR5: Nest GET cross-outlet PIN `OUTLET_MISMATCH` — not Scaffold ✅ |
| `era-fnb-pos/__tests__/unsent-leave-flow.spec.ts` | FNB-WEB-PR2 r9: failed unsent fire blocks leave/nav (send path) — not Scaffold ✅ |
| `era-fnb-pos/__tests__/new-mode-kitchen-print-menu.spec.ts` | FNB-WEB-PR2 r8/r9: overflow garson/kds/print-queue (`capabilities.till`, waiter kitchen perm) — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pin-outlet-unsent-guard.spec.ts` | FNB-WEB-PR2 r8: unsent kitchen line count before PIN outlet switch / leave — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-new-mode-ui-logic.spec.ts` | FNB-WEB-PR2 UX: zero `totalAzn`, VOID manager PIN codes — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-web-pr2.spec.ts` | FNB-WEB-PR2 diacritics, precheck `printerConfigured`, `parsePayFiscalUi`, optional void reason, outlet `shifts/open` — not Scaffold ✅ |
| `era-fnb-pos/__tests__/ticket-batch-move-op.spec.ts` | FNB-WEB-PR2 r3/post-r3: tx recalc, kitchen-live close, job `printerConfigured`, invalid qty, partial split, move hook — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pin-clock-in.spec.ts` | FNB-WEB-PR1 §16.2.1 roster/outlet clock — not Scaffold ✅ |
| `era-fnb-pos/__tests__/staff-roster-login.spec.ts` | FNB-WEB-PR1 login resolver — not Scaffold ✅ |
| `era-fnb-pos/__tests__/integration/fnb-shared-auth-tenant.integration.spec.ts` | FNB-WEB-PR1 SHARED tenant terminal/PIN (two orgs) — not Scaffold ✅ |
| `era-fnb-pos/__tests__/staff-outlet-access.spec.ts` | FNB-WEB-PR1A stale `cpRevision`, CP-linked sync apply, `hasStaffOutletAccess` deny — not Scaffold ✅ |
| `era-fnb-pos/__tests__/staff-outlet-registry.spec.ts` | FNB-WEB-PR1A XUDMANI linked vs NAFTANI F&B-only (no DISKO alias) — not Scaffold ✅ |
| `era-fnb-pos/__tests__/integration/staff-outlet-sync.integration.spec.ts` | FNB-WEB-PR1A revocation repro + F&B-only preserve — not Scaffold ✅ |
| `era-orchestrator/.../workforce-fnb-staff-outlet.integration.spec.ts` | FNB-WEB-PR1A orch backfill skip NAFTANI, actor/`elevated` replace — not Scaffold ✅ |
| `era-orchestrator/.../workforce-fnb-staff-outlet.service.spec.ts` | FNB-WEB-PR1A `clientFnbRevision` → `ORCH_REVISION_NEWER` — not Scaffold ✅ |
| `era-fnb-pos/__tests__/integration/commercial-outlets-upsert.shared.integration.spec.ts` | FNB-09 / FNB-WEB-PR1A SHARED materialize upsert with stale process bind — not Scaffold ✅ |
| `era-fnb-pos/__tests__/staff-outlet-orchestrator-backfill.spec.ts` | FNB-WEB-PR1A unscoped org discovery for backfill worker — not Scaffold ✅ |
| `scripts/__tests__/check-pin-outlet-central-guard.spec.mjs` | FNB-WEB-PR1A central guard + **all enterFnbStaff routes** guarded or documented exempt (r6) — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pin-outlet-data-guard.spec.ts` | FNB-WEB-PR1A query `outletId` deny + catalog `OUTLET_REQUIRED` — not Scaffold ✅ |
| `era-fnb-pos/__tests__/staff-outlet-orch-notify.spec.ts` | FNB-WEB-PR1A orch sync actor/revision + pending `fnbRevisionAtQueue` / ORCH_REVISION_NEWER; CP 403 not queued (r7) — not Scaffold ✅ |
| `era-fnb-pos/__tests__/integration/labor-roster-outlet.integration.spec.ts` | FNB-WEB-PR1A r7 roster guard/sync negatives + r8 secrets CI hygiene (runtime PIN) — not Scaffold ✅ |
| `era-orchestrator/.../structure-internal.controller.spec.ts` | FNB-09 managed-secret token on structure internal — not Scaffold ✅ |
| `era-orchestrator/.../structure-internal.http-guard.spec.ts` | PR #271 global JwtAuthGuard + service bearer on sync-fnb + outlets/upsert (F&B/retail paths) — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-outlet-commercial-resolve.spec.ts` | FNB-WEB-PR1A unmapped ops/commercial resolve (no silent alias) — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pos-ui-mode.spec.ts` | (no AC) FNB-HALL-01 Elektra default + Classic kept — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pos-table-code.spec.ts` | (no AC) FNB-03 / FNB-HALL-01 table code families + grid bbox — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pos-table-create.spec.ts` | (no AC) autonumber, bulk skip, exact manual dup, table-route vs global P2002 — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pos-table-single-grid.spec.ts` | (no AC) approved single-POST grid slot — not Scaffold ✅ |
| `era-fnb-pos/__tests__/tables-admin-saving.spec.ts` | (no AC) FNB-03 admin save `busy` on create/edit + bulk — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-outlet-scoped-plu.spec.ts` | (no AC) FNB-03 PLU per outlet + legacy reuse + channel sync — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-public-menu-outlet-plu.spec.ts` | (no AC) FNB-03 public menu outlet filter — not Scaffold ✅ |
| `era-fnb-pos/__tests__/offline-idb-compat.spec.ts` | (no AC) FNB-03 / FNB-STAGE1 offline IDB v3 shared opener — not Scaffold ✅ |
| `era-fnb-pos/__tests__/catalog-snapshot-outlet.spec.ts` | (no AC) FNB-03 / PR1A PIN catalog snapshot outlet scope — not Scaffold ✅ |
| `era-fnb-pos/__tests__/desktop-catalog-outlet.spec.ts` | (no AC) FNB-03 / FNB-DESKTOP-01 desktop catalog scope — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-daily-menu-outlet.spec.ts` | (no AC) FNB-03 daily board item outlet guard — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-desktop-addline-idempotent.spec.ts` | (no AC) FNB-DESKTOP-01 idempotent line before outlet mismatch — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-ticket-table-outlet.spec.ts` | (no AC) FNB-03 `TABLE_OUTLET_MISMATCH` helper — not Scaffold ✅ |
| `era-fnb-pos/__tests__/pos-tables-permission.spec.ts` | (no AC) `TABLES_MANAGE` manager vs waiter — not Scaffold ✅ |
| `apps/era-fnb-desktop/frontend/src/ui/posUiMode.spec.ts` | (no AC) FNB-DESKTOP-01 Elektra default — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-desktop-device.spec.ts` | (no AC) FNB-DESKTOP-01 — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-desktop-pay.spec.ts` | (no AC) FNB-DESKTOP-01 pay/refund/signature negatives — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-desktop-kitchen.spec.ts` | (no AC) FNB-DESKTOP-01 kitchen route negatives — not Scaffold ✅ |
| `era-fnb-pos/__tests__/print-job-relay-auto-retry.spec.ts` | FNB-WEB-PR3 §23.3.8 eligible-only scheduler — not Scaffold ✅ |
| `era-fnb-pos/__tests__/integration/kitchen-fire-relay.integration.spec.ts` | FNB-WEB-PR3 relay, monotonic `relayDeliverySeq` 1…6, §23.3.8 caps/no-dup, blocked idempotency, concurrent fire, roster, copies/locale (Postgres) — not Scaffold ✅ |
| `apps/era-fnb-desktop/internal/app/relay_print_outcome_test.go` | FNB-DESKTOP-01 0.2.0 `relayPrintOutcome` (unreachable-before-send vs unknown) — not Scaffold ✅ |
| `apps/era-fnb-desktop/internal/app/service_relay_pull_test.go` | FNB-DESKTOP-01 / FNB-WEB-PR3 distinct `deliverySeq` ack outbox on two relay pulls — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-desktop-print-relay.spec.ts` | FNB-WEB-PR3 `print.relay` replay must not reopen terminal jobs — not Scaffold ✅ |
| `era-fnb-pos/__tests__/kitchen-fire-pr3.spec.ts` | FNB-WEB-PR3 delivery mode + server-owned desktop version — not Scaffold ✅ |
| `era-fnb-pos/__tests__/kitchen-render-v1.spec.ts` | FNB-WEB-PR3 structured kitchen document keeps AZ/Cyrillic; unknown print outcome is not auto-retried — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-desktop-shift.spec.ts` | (no AC) FNB-DESKTOP-01 X sales and drawer math — not Scaffold ✅ |
| `era-fnb-pos/__tests__/fnb-desktop-staff-login.spec.ts` | (no AC) FNB-DESKTOP PR 1б orchestrator PIN, legacy gate, roster — not Scaffold ✅ |
| `apps/era-fnb-desktop/internal/app/service_restart_test.go` | (no AC) persisted reconnect + session restore — not Scaffold ✅ |
| `apps/era-fnb-desktop/internal/app/service_connection_test.go` | (no AC) PR #267 r3 bootstrap session vs policy/catalog — not Scaffold ✅ |
| `apps/era-fnb-desktop/internal/app/service_restart_background_test.go` | (no AC) PR #267 r3 default background restart restore — not Scaffold ✅ |
| `apps/era-fnb-desktop/internal/app/service_post_staff_test.go` | (no AC) PR #267 r3 postStaff 403 revalidation — not Scaffold ✅ |
| `apps/era-fnb-desktop/frontend/src/domain/staffSession.spec.ts` | (no AC) PR #267 r3 restore gate helpers — not Scaffold ✅ |
| `apps/era-fnb-desktop/frontend/src/features/shellRestore.spec.tsx` | (no AC) PR #267 r3 cook restore UI gate — not Scaffold ✅ |
| `apps/era-fnb-desktop/internal/app/service_restore_round4_test.go` | (no AC) PR #267 r4 restore stuck/offline/429/connect — not Scaffold ✅ |
| `apps/era-fnb-desktop/frontend/src/domain/useStaffRestorePolling.spec.ts` | (no AC) PR #267 r5 restore backoff + unmount — not Scaffold ✅ |
| `apps/era-fnb-desktop/frontend/src/features/shellRestoreBackoff.spec.tsx` | (no AC) PR #267 r5 no sync storm under real timers — not Scaffold ✅ |
| `apps/era-fnb-desktop/frontend/src/features/shellRestoreRetry.spec.tsx` | (no AC) PR #267 r4 restore poll + EndShift — not Scaffold ✅ |
| `apps/era-fnb-desktop/internal/app/service_staff_auth_map_test.go` | (no AC) session HTTP code mapping + r3 session 429 transient — not Scaffold ✅ |
| `apps/era-fnb-desktop/internal/app/service_staff_http_test.go` | (no AC) `X-Fnb-Staff` on staff list/session — not Scaffold ✅ |
| `apps/era-fnb-desktop/frontend/src/domain/kitchenSend.spec.ts` | (no AC) sendable unsent lines for staff switch — not Scaffold ✅ |
| `packages/era-desktop-shell/go/eraapi/eraapi_staff_test.go` | (no AC) `GetJSONWithStaff` header — not Scaffold ✅ |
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
| `era-fnb-pos/__tests__/fnb-session-request-tenant.spec.ts` | (no AC) FNB-09 SSO session → `requestOrganizationId` + tenant Prisma — not Scaffold ✅ |
| `era-fnb-pos/__tests__/commercial-outlet-materialize.spec.ts` | (no AC) FNB-09 CP→F&B upsert/sync + batch skip `RESTAURANT` — not Scaffold ✅ |
| `era-orchestrator/apps/api/src/structure/structure-delete-outlet.spec.ts` | (no AC) FNB-09 CP outlet delete → F&B ops deactivate — not Scaffold ✅ |
