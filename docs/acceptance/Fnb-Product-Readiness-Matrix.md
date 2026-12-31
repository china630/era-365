# F&B — Product Readiness Matrix (one screen)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.4  
**Purpose:** answer «readiness / can we show / sell?».  
**Not the same as** [`Fnb-Implementation-Matrix.md`](./Fnb-Implementation-Matrix.md) (= Scaffold BE / AC only).  
**Not** [`READINESS_MATRIX.md`](../READINESS_MATRIX.md) (engineering API/DELIVERY %).

**Sources:** Sprint-Index · Implementation-Matrix · UAT-SMOKE · COVERAGE · Pilot · [`docs/editions/fnb.yaml`](../editions/fnb.yaml)

**Legend:** ✅ · 🟡 · ❌/`[ ]` · ⏸ external · `n/a`  
**Row rollup** = worst(Gate, BE, UI, Demo/TE, Pilot lab, Pilot field) — not BE alone.

**Closeout (2026-12-31 PR #285 FNB-WEB-PR6A head `33e88536b`, checklist 1–6):** COVERAGE §28.3.5/3.6 + admin i18n labels; **No Scaffold ✅** / **SCREEN** — not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot `[ ]` / Edition `mvp` / Sell **unchanged** — rollup **🟡**. `fnb.yaml` untouched. CI **33/33**. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #285 FNB-WEB-PR6A post-merge `master`, checklist 1–6):** COVERAGE `FNB-WEB-PR6A` + `HOT-NA-01` deepen; rollup **🟡**; Gate/Sell unchanged.

**Closeout (2026-12-30 PR #273 merged `master` `6125f74cf`, checklist 1–6 post-merge):** PR5 on trunk; PR4 UAT still unsigned. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. jest **352** + integration **41** on `master`. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #281 FNB-WEB-PR6 head `b950564fb4`, checklist 1–6):** COVERAGE `FNB-WEB-PR6` actors (waiter `tickets.move` + manager queue; merge preview totals). **No Scaffold ✅** / **SCREEN** — not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot `[ ]` / Edition `mvp` / Sell **unchanged** — rollup **🟡**. Proof jest **356** + integration **52** + CI fnb satellite PASS; browser owner + waiter queue az/ru unsigned. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #274 FNB-WEB-PR4 head `d4ab6df5a`, checklist 1–6):** COVERAGE `FNB-WEB-PR4` jest **346**; merge master docs union. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot `[ ]` / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. CI green `d4ab6df5a`. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #273 FNB-WEB-PR5 verify `3e5c0dced` / head `1f87deba7`, checklist 1–6):** Merge master #274+#243; COVERAGE actors PR4/PR5 + UNIFIED-AUTH manager paths. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. Proof jest **352** + integration **41**; CI **30/30**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #274 FNB-WEB-PR4 round-3 head `9a12cfa4c`, checklist 1–6):** COVERAGE `FNB-WEB-PR4` API/UI actors updated; R3 fixes checks/dashboard/**классический**/**новый** in-house. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #274 FNB-WEB-PR4 acceptance `1489944ec`, checklist 1–6):** COVERAGE `FNB-WEB-PR4` actors; IM/PRM/Sprint/UI board; round-2 engineering + cloud browser UAT (SCREEN, not SHOW). **No Scaffold ✅**. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.
**Closeout (2026-12-30 PR #273 FNB-WEB-PR5 `e501fd372`, checklist 1–6):** COVERAGE actors; jest **342** / integration **23**; real orch demo (PIN + bell); manager queue **SCREEN** — not SHOW. **No Scaffold ✅**. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `check:acceptance` + `:strict` PASS. `fnb.yaml` untouched.
**Closeout (2026-12-30 PR #273 FNB-WEB-PR5 `eadbd766a`, checklist 1–6):** COVERAGE `FNB-WEB-PR5`; merge master + i18n guards; manager queue **SCREEN** (browser lab E2E az/ru — not signed SHOW/UAT). **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.


**Closeout (2026-12-30 orchestrator PR #271 HEAD `f803dac4e`, checklist 1–6):** Merge `master` #257 + orch `@Public()` on `v1/internal/structure/*` (deploy sync-fnb + sat upsert callers); no F&B app diff in closeout commit. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #267 desktop PR 1б review r5 B1, checklist 1–6):** **1)** COVERAGE `FNB-DESKTOP-01` r5 (`docs/coverage/fnb.md`). **2)** IM **no Scaffold ✅**. **3)** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot `[ ]` / Edition `mvp` / Sell **unchanged** — rollup **🟡**. **4)** Sprint S-DESKTOP `[~]`; UI board **SCREEN**; `fnb.yaml` untouched. **5)** `check:acceptance` + `:strict` PASS. **6)** `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #267 merge `master` + r2, checklist 1–6):** Trunk #256 kitchen/relay on `master` merged into PR #267; COVERAGE `FNB-DESKTOP-01` + `FNB-WEB-PR3`; **no Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #262 review R4 `1106f5fa5` + `8f3172b90`, checklist 1–6):** CI hygiene — design-token outlet select + restore orch/finance artifacts from `master`; **no Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #262 review R3 merge `master` `ce11c7992`):** Merge #258/#256/#257 + outlet-scoped PLU preserved; PIN + catalog snapshot scope intact. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched.

**Closeout (2026-12-30 PR #262 review R2 `97c02eb3e`):** Error-handling regression fix only; COVERAGE actor wording (classic/new POS). **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #262 review R1 `1834e1243`):** Outlet-scoped till PLU + menu follow ticket/selected outlet; offline queue IDB v3; daily menu outlet picker; desktop unbound catalog preserved. COVERAGE FNB-03 (+ FNB-DESKTOP-01 catalog note); IM residual + negative index; module map + ADR hotel-revenue. **No Scaffold ✅** / not SHOW (UAT duplicate PLU unsigned). Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.
**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review r10, checklist 1–6):** r10 tsconfig exclude restores Next `tsc`/build; r9 behaviour unchanged. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review r9, checklist 1–6):** r9 boot + unsent-fire nav guard + caps/CI hygiene; COVERAGE/IM/module map. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review r8 `4a9315996`, checklist 1–6):** new-mode PIN outlet switch + kitchen/print overflow links; COVERAGE/IM/module map. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 merge `master` `27c89be2a`, checklist 1–6):** COVERAGE/IM/PRM/Sprint/UI board — FNB-WEB-PR2 + cross-ref #256 precheck / #258 outlet access on merged branch; no new SHOW screens. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 UX `39ab528d5`):** checklist 1–6 — zero-total close + VOID PIN + batch İkram labels; COVERAGE/IM/PRM/Sprint/UI board. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 post-r3 `7f4397d36`):** acceptance checklist 1–6 — COVERAGE/IM/PRM/Sprint/UI board synced; İkram/Zayi void guard + line-op UX + job precheck + classic discount row. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review r3 `e9c5199d1`):** r3 review remediation — **no Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review r2 `74d360076`):** r2 deepen — **no Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #257 FNB-WEB-PR2 review `42d6b81e7`):** COVERAGE `FNB-WEB-PR2` actors; IM/PRM/UI board/Sprint synced; PR2 ops/pay deepen — **no Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.
**Closeout (2026-12-30 PR #256 merge master `42d69643e`, checklist 1–6):** COVERAGE `FNB-WEB-PR3` + `FNB-WEB-PR1A` actors (catalog v10; PR3 routes + #258 PIN outlet scope); IM/PRM/Sprint synced; no new screens. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #256 r6 `a2b6783ee`, checklist 1–6):** merge master; ADR Accepted; COVERAGE/IM/Sprint/UI board synced. **No Scaffold ✅**. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #256 r5 `f0f26b0de`, checklist 1–6):** COVERAGE/IM/Sprint/changelog/UI board — r5 monotonic relay seq + desktop outcome narrow; no new routes. **No Scaffold ✅**. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #256 r4 `ea771f796`, checklist 1–6):** COVERAGE/IM/Sprint/changelog — §23.3.8 `printer_unreachable`-only auto-retry + desktop `deliverySeq` ack; migration `20261230250000`. **No Scaffold ✅**. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #256 FNB-WEB-PR3 review `87af826a7`):** Acceptance checklist 1–6 — blocked idempotency, `20261230240000`, precheck, print-queue i18n; IM/PRM/Sprint synced. **No Scaffold ✅**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #256 FNB-WEB-PR3 r2 `3d9a9abb4`):** Spec §23 kitchen/print engineering — COVERAGE actors `FNB-WEB-PR3` + `FNB-DESKTOP-01` 0.2.0; IM/PRM/Sprint/UI board; structured relay + desktop 0.2.0; garson · KDS deepen · print-queue · admin kitchen delivery **SCREEN** (not SHOW). **No Scaffold ✅**. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #258 FNB-WEB-PR1A r8 acceptance `62c99799c`):** Checklist 1–6 — test/CI hygiene only; rollup **🟡** unchanged. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #258 FNB-WEB-PR1A r7 acceptance `2e465e181`):** Checklist 1–6 — API-only deepen (roster pre-write AuthZ, backfill revision, pending actor); no new screens. Rollup worst-layer **🟡** (UI/Demo). **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #258 FNB-WEB-PR1A r6 acceptance `e14bdc7af`):** Checklist 1–6 complete; rollup worst-layer **🟡** (UI/Demo). **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #258 FNB-WEB-PR1A r5 `3d550f538`):** r5 AuthZ deepen — PIN query-outlet guard + orch roster pending sync; no new screens. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #258 FNB-WEB-PR1A r4 `234773878`):** Superseded for PRM narrative by r5 above.


**Closeout (2026-12-30 PR #255 narrow `ab510bc1b`):** ADR + COVERAGE align manual open with master (no float on existing OPEN); desktop shift open PMS behaviour restored. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #255 final acceptance `f755eede5`):** Post-merge closeout — COVERAGE `FNB-WEB-PR1` + `FNB-DESKTOP-01` shift lock + `UNIFIED-AUTH` terminal GET tenant; IM/PRM/Sprint synced; new-mode SHIFT_STALE UI deepen. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #255 FNB-WEB-PR1 acceptance closeout `71abbf4bf`):** New web POS spec PR 1 foundation + NO-GO remediation — COVERAGE actors `FNB-WEB-PR1`, `UNIFIED-AUTH-01`, `FNB-CARD-01`; IM/PRM §19 partial tracker; UI board **SCREEN** row; Sprint S-WEB-PR1 `[~]`. **No Scaffold ✅** / not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-29 PR #250 `d4452a2bf` Postgres integration + reprovision test):** `fnb-integration.yml` + real-Prisma SHARED auth harness; orch reprovision jest mock — **no** UI/Scaffold ✅ / Sell change. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. AC-FNB-AUTH-UNIFIED / AC-FNB-AUD 🟡. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-29 PR #250 `943d1b027` SHARED reference tenant):** PIN `sub` fix, refresh/audit ALS, static guard, COVERAGE/API deepen — **no** UI/Scaffold ✅. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup **🟡**. `fnb.yaml` untouched. AC-FNB-AUTH-UNIFIED 🟡. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-29 table create re-review `43a0e8c60`):** NO-GO fixes: no global P2002; `TABLE_DUPLICATE` on table routes only; typed code exact match; az **Masa**; admin save `busy`; owner-kept single-create grid auto-place (module map + coverage). COVERAGE actors FNB-03/FNB-HALL-01; IM/ Sprint/UI board synced. **No Scaffold ✅** (no PRD AC). Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡. `fnb.yaml` untouched. `check:acceptance:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-29 table autonumber / bulk / TABLE_DUPLICATE):** Prod bugfix on `POST /api/tables`, `POST /api/tables/bulk`, Elektra **+ New table**, `/floor/hall`, `/admin/tables` — autonumber, localized duplicate, numeric-equivalent skip (bulk). Superseded for P2002 scope by re-review row above. UAT-SMOKE §7.

**Closeout (2026-12-30 PR #267 desktop PR 1б review r1 + acceptance checklist):** Checklist 1–6 — COVERAGE `FNB-DESKTOP-01` actors; IM **no Scaffold ✅** (engineering, UAT unsigned); PRM Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot `[ ]` / Edition `mvp` / Sell **unchanged**; UI board FNB-DESKTOP-01 SCREEN; Sprint S-DESKTOP `[~]`; `fnb.yaml` untouched. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-29 desktop 0.1.5 auth + release build):** Desktop standalone login aligned with unified auth + SHARED `orgNo`; release pipeline generates Wails bindings before Vite. UI class stays SCREEN, not SHOW (UAT unsigned; exe artifact = `fnb-desktop-release` only). Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡. `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-28 PR1 CP→F&B outlets / NAFTA 3А):** Orch Structure F&B commercial outlet create/update/**delete** materializes ops rows (`active: false` on CP delete, no menu wipe); SHARED bridge + `/select-outlet` error surface; backfill skips retired `RESTAURANT` per row. COVERAGE FNB-09 + orch CP-STRUCTURE/CP-OUTLET API/SCREEN updated; IM FNB-09 deepen **no Scaffold ✅** (out of BE rollup); UAT FB-OUTLET-01 expanded. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡. `fnb.yaml` untouched. Platform S-CONTROL-HOME [~] (F&B materialize landed; other sats open). `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-20 staff access cards):** `/pin` and the desktop till accept MSR/RFID cards with PIN fallback. `/admin/roster` binds cards. UI class stays SCREEN, not SHOW (UAT unsigned). Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡 (worst of UI 🟡, Demo 🟡, Pilot open). `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-20 Elektra till modes):** Web `/floor` and the desktop hall default to Elektra (outlet cards, chessboard, order) and keep Classic 3-column switchable. Shelled web pages keep the mode toggle in the left header slot. UI class stays SCREEN, not SHOW (UAT unsigned; Windows exe not built). Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡 (worst of UI 🟡, Demo 🟡, Pilot open). `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-20 desktop ERA UI):** Desktop frontend restyled to ERA F&B POS tokens and ElektraWeb layout. UI class stays SCREEN, not SHOW (UAT unsigned; Windows exe not built). Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡 (worst of UI 🟡, Demo 🟡, Pilot open). `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-20 desktop 0.1.4):** Desktop cash shift, X/Z, gün sonu, and update check landed in the mocked shell. UI class stays SCREEN, not SHOW (UAT unsigned; Windows exe not built). Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡 (worst of UI 🟡, Demo 🟡, Pilot open). `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-20 desktop 0.1.3):** Desktop kitchen routing, network print queue, and KDS board landed in the mocked shell. UI class stays SCREEN, not SHOW (UAT unsigned; Windows exe not built). Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡 (worst of UI 🟡, Demo 🟡, Pilot open). `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-20 desktop 0.1.2):** Desktop payment window, closed-check actions, and fiscal status landed in the mocked shell. UI class stays SCREEN, not SHOW (UAT unsigned; Windows exe not built). Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡 (worst of UI 🟡, Demo 🟡, Pilot open). `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-11 desktop 0.1.0):** New SatAdmin screen `/admin/desktop-devices` and a mocked desktop shell. UI class SCREEN, not SHOW (UAT unsigned; Windows exe not built). Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡 (worst of UI 🟡, Demo 🟡, Pilot open). `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 event token):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡 (worst of UI 🟡, Demo 🟡, Pilot open). No new screen. `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 Stage1 residual close):** split/touch/PWA/Garson/portions/CRM/labor/X stub + hotel PAID closed-actions. Still SCREEN / AC 🟡 / UAT unsigned — not SHOW. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 native handlers):** Public Nest routes call their handler body. The image starts Nest through `tsconfig.nest.json` so parameter decorators load. No new screen. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. Rollup unchanged. `fnb.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-10 access denied):** A missing screen grant opens `/access-denied`. A PIN session still returns to the floor. AC-FNB-RBAC stays 🟡. Gate / BE / UI / Demo / Pilot / Sell unchanged. Edition yaml untouched.

**Closeout (2026-11-10 settings split):** Catalog v7. `admin:master_data` is dropped. Audit, links, and limits are their own screens. Buffet cost and integration writes use the buffet and integration keys. AC-FNB-RBAC stays 🟡. Gate / BE / UI / Demo / Pilot / Sell unchanged. Edition yaml untouched.

**Closeout (2026-11-10 entity grid):** `/admin/access` is an entity × View / Change / Operate / Admin grid. Turning kitchen display off hides only the KDS screen and bump, not menu admin. FNB-RBAC-01 stays SCREEN. Gate / BE / UI / Demo / Pilot / Sell unchanged. Edition yaml untouched.

**Closeout (2026-11-05 staff cədvəl):** FNB-CEDVEL-01 SCREEN/API (not SHOW). AC-FNB-CEDVEL 🟡 out of BE rollup. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index S-CEDVEL [~]; `fnb.yaml` untouched. Second-pass: cedvel API `denyUnlessPermission` + binding `orgUnitOptions` — no Gate/Demo/Pilot/Sell flip.

**Closeout (2026-11-09 hall till):** FNB-HALL-01 SCREEN/API (not SHOW). No Scaffold ✅ (no PRD AC). Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index S-HALL [~]; `fnb.yaml` untouched.

**Closeout (2026-11-06 cedvel UX deepen):** FNB-CEDVEL-01 stays SCREEN/API (click-cell shift, week chrome, copy week) — **not SHOW**. AC-FNB-CEDVEL 🟡. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `fnb.yaml` untouched. Second-pass: copy replace guard — no Gate/Demo/Pilot/Sell flip.

**Closeout (2026-11-10 cedvel IA):** `/admin/cedvel` last before Settings; settings collapsed; sequential week→personnel; P2002-safe binding/week. Still SCREEN/API — **not SHOW**. AC-FNB-CEDVEL 🟡. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `fnb.yaml` untouched. Second-pass: week create race — no Gate/Demo/Pilot/Sell flip.

---

## Line summary (SSOT readiness)

| Edition | Gate | Scaffold BE | UI | Demo / TE | Pilot lab | Pilot field | Edition | Sell / show |
|---------|------|-------------|----|-----------|-----------|-------------|---------|-------------|
| **F&B** | ✅ | ✅ | 🟡 | 🟡 | [ ] | [ ] | `mvp` | do not claim GA — pilot open |

---

## UI (short)

**UI class rollup:** SCREEN — [UI-COVERAGE-BOARD.md](./UI-COVERAGE-BOARD.md). This table is sell/show; «is there a screen?» lives on the board.

| Surface | Path | Level |
|---------|------|-------|
| New web POS PR1 (FNB-WEB-PR1) | `/pin` · `/floor` new-mode covers/precheck · `StaffCardSwitch` · dashboard/fiscal gate | 🟡 SCREEN (spec §19 partial; auto-open + auth/labor deepen; UAT open — not SHOW. Gate/Demo/Pilot/Sell unchanged) |
| New web POS PR2 (FNB-WEB-PR2) | `/floor` new-mode + classic · `/garson` `/kds` `/print-queue` via ⋮ · `PinOutletSwitch` · `/print/adisyon` · line/batch ops | 🟡 SCREEN (spec §26/§11.2; r8 `4a9315996`; browser UAT NOT RUN; not SHOW. Gate/Demo/Pilot/Sell unchanged) |
| New web POS PR3 kitchen/print (FNB-WEB-PR3) | `/garson` · `/kds` · `/print-queue` · `/admin/settings` kitchen delivery | 🟡 SCREEN (spec §23; ADR Accepted 2026-12-30; `a2b6783ee` r6 merge/review pass; r5 monotonic seq + desktop outcomes; Postgres/Go proof; signed browser UAT open — not SHOW. Gate/Demo/Pilot/Sell unchanged) |
| New web POS PR4 period reports (FNB-WEB-PR4) | `/checks/period` · `/dashboard/period` · **новый** guest/public menu · header print status · check card queue history | 🟡 SCREEN (spec §12.3 + §24; `d4ab6df5a` + trunk `6125f74cf` — line-op + `managerRequestHistory`; jest **352** + integration **41**; az/ru PR #274 attachments — signed field UAT open — not SHOW. Gate/Demo/Pilot/Sell unchanged) |
| New web POS PR5 approvals (FNB-WEB-PR5) | **«новый»** `/floor` bell + printer + pending badge · `ManagerApprovalChoiceModal` · `/manager-requests` · overflow «Запросы менеджеру» · classic void gated | 🟡 SCREEN (spec §21 ADR 25.1 Proposed; merged `master` #273 `6125f74cf`; jest **352** + integration **41**; real orchestrator browser E2E — acceptance **19.13** / signed UAT **not SHOW**. Gate/Demo/Pilot/Sell unchanged) |
| New web POS PR6 cross-outlet (FNB-WEB-PR6) | **«новый»** move/merge/move-lines cross-outlet picker + `/manager-requests` `TRANSFER_OUTLET_*` | 🟡 SCREEN (spec §22 ADR 25.2 Proposed; PR #281 `b950564fb4`; jest **356** + integration **52**; owner E2E transfer/merge + queue; waiter `tickets.move` → manager queue az/ru — unsigned, **not SHOW**. Gate/Demo/Pilot/Sell unchanged) |
| New web POS PR6a stock write-off (FNB-WEB-PR6A) | SatAdmin `/admin/stock-write-off` (effective mode i18n) · hotel `/night-audit` F&B open-check banner | 🟡 SCREEN (spec §28 ADR 25.7 Proposed; PR #285 `33e88536b`; §28.3.5 legacy until orch row; browser admin Nest+PG prod — **not SHOW**. Gate/Demo/Pilot/Sell unchanged) |
| Multi-outlet staff PR 1а (FNB-WEB-PR1A) | `/select-outlet` PIN · `PinOutletSwitch` · `/admin/roster` staff-by-outlet tab + outlets modal + bulk summary · orch workforce F&B panel | 🟡 SCREEN (spec §25.6/§27; r7 roster POST pre-write + CP rollback + backfill `cp_revision` (API); r6 orch AuthZ/revision + §27.5 exempts + reports JWT; r5/r4 UI/API; UAT unsigned — not SHOW. Gate/Demo/Pilot/Sell unchanged) |
| POS / KDS | `floor + KDS` | 🟡 |
| ERA Kafe till | `/floor` `/pin` `/m/[slug]` `/kafe` | 🟡 |
| Admin | `/admin` | 🟡 |
| Access matrix | `/admin/access` | 🟡 SCREEN (FNB-RBAC-01; not SHOW) |
| Edition + halls | `/admin/settings` (Halls modal) · orch `/settings/subscription` F&B edition card | 🟡 SCREEN (FNB-09 / FNB-10 API; browser run and UAT step open) |
| Buffet planner | `/admin/buffet/*` submenu (module `fnb_buffet_planner`) | 🟡 SCREEN (playbook: PageHeader.actions, composition modal, nav collapse; service dates `дд.мм.гггг`; date controls are `DatePicker`. Does not move Gate, UI 🟡, Demo 🟡, Pilot, or edition. UAT FB-5 unsigned — not SHOW) |
| Buffet cost attribution | `/admin/settings` (Finance web URL) + `/admin/buffet/*` · Finance `/inventory/buffet-food-cost` | 🟡 SCREEN (KPI planks; Hotel/HR via peer/orch not Settings URLs; punchlist open — not SHOW) |
| Outlets (multi-café) | `/select-outlet` + `/admin/settings` caps/shape/DELETE; Floor till-only; Buffet cap filter; pay `printChrome` | 🟡 SCREEN (FNB-09; Elektra outlet cards / Classic list; **CP→F&B materialize (3А)** on CP create/update/delete (`active: false` on CP delete); SHARED staff JWT `organizationId` on `/api/outlets`; API/network errors on `/select-outlet`; staging RESTAURANT→NAFTANI 2026-10-29; UAT FB-OUTLET-01 open — not SHOW) |
| Mutation audit (FNB-AUD-01) | `/admin/audit` + `GET /api/admin/audit` (CatalogField incl. PosShift) | SCREEN / 🟡 — Layer A + Wave B PAY/DEFER_HUB/PosShift + Wave E compound index (2026-10-29); UAT open — not SHOW; hash-chain deferred. Does not move Gate, Demo, Pilot, or Sell |
| Staff cədvəl (FNB-CEDVEL-01) | `/admin/cedvel` (last before Settings) | SCREEN / 🟡 — WEEK_PERSON click-cell + week chrome; settings collapsed; PIN `StaffRoster` separate; UAT open — not SHOW. Does not move Gate, Demo, Pilot, or Sell |
| Staff access cards (FNB-CARD-01) | `/pin` · `/admin/roster` · desktop till | SCREEN / 🟡 — card swipe + PIN pad; bind/rebind/revoke; HMAC + last4 only; UAT open — not SHOW. Does not move Gate, Demo, Pilot, or Sell |
| Nafta hall (FNB-HALL-01) | `/floor` · `/orders` · `/reports/journal` · `/reports/x` · `/admin/limits` | SCREEN / 🟡 — Elektra default till (outlet cards, chessboard, order) plus switchable Classic 3-column; shelled pages keep the mode toggle in the left header slot; precheck and paid slip, floor room charge, colored journal, X/handover print. UAT unsigned — not SHOW. Gate/Demo/Pilot/Sell unchanged |
| Desktop devices (FNB-DESKTOP-01) | `/admin/desktop-devices` · desktop shell (mocked Playwright, not a web till) | SCREEN / 🟡 — **0.2.0** server relay + PR 1б (PR #267 r5): login+PIN/card, restore poll stable loop + backoff + Retry/EndShift, connect when no persisted URL, bootstrap session + postStaff revalidation, persisted reconnect, session revoke, staff-switch send (course&gt;0, honors `serverOwnedKitchenPrint`), `X-Fnb-Staff`; **#262** outlet-scoped catalog/PLU on shared API; hall **новый**/классический; preflight before cutover. Branch merges trunk #257/#262. UAT unsigned. Exe via `fnb-desktop-release`. Not SHOW. Does not move Gate, Demo, Pilot, or Sell |
| Stage1 pay/fiscal (FNB-STAGE1-01) | `/floor` · `/orders` TicketPaymentsPanel · `/garson` · `/sales` closed-check · `/admin/settings` Ödəniş · `/admin/fiscal-status` · `/admin/menu` modifiers/portions · `/reports/day-close` · `/reports/x` · `/print/adisyon/[id]` · hotel `/front-cash/pending` | SCREEN / 🟡 — residual engineering closed; UAT-FNB-STAGE1 unsigned — not SHOW. Gate/Demo/Pilot/Sell unchanged |

Admin modal CRUD is in place for menu, tables, settings (incl. create outlet), daily-menu board, and buffet planner (submenu + composition/copy/spawn); RBAC matrix is SCREEN engineering — sell/show remains 🟡 until live sign-off.

**Having routes ≠ UI ready for sell.** Demo/TE stays 🟡 until live sign-off.

---

## Pilot / field

| Item | Status | Evidence |
|------|--------|----------|
| Lab RT (UAT-SMOKE) | [ ] | `era-fnb-pos/doc/UAT-SMOKE.md` |
| Stage1 lab (UAT-FNB-STAGE1) | [ ] | `era-fnb-pos/doc/UAT-FNB-STAGE1.md` (unsigned) |
| Field checklist | [ ] | — |
| Partner / customer sign-off | [ ] | — |

---

## Sell / show rules

- Edition column copies `docs/editions/fnb.yaml`.
- Sell text must not contradict the worst layer above.
- Forbidden: «ready» / «GA» while Pilot field open or Demo ❌.
- Forbidden: claiming ERA Kafe **GA** while Pilot field is open. Street café SKUs (`industry_fnb_pos`, Zal, KDS, QR) are **mvp** on the existing F&B SHARED pool; Foundation is waived until NAS.
- Edition, hall preset, and hotel mode are separate fields (ADR era-kafe-edition §1a). Upgrade ERA Kafe → full F&B adds no price line and keeps the Foundation waiver. Banquet is a stored preset without screens — do not sell banquet halls.
- Buffet Planner (`fnb_buffet_planner`, FNB-BUFFET-01) is SCREEN/API only — do not sell as Pilot-ready or GA until UAT FB-5 **signed** + Finance warehouse scope (`FIN-INV-SCOPE-01`) close. WP0–WP8 code ≠ SHOW.
- Buffet cost attribution (FNB-BUFFET-COST-01): Waves 1–6 + Phase A–D + chef-ready + WP0–WP8 **SCREEN** (C8 = future RBAC; C3 won't-do; A9 punchlist open/unsigned). Unsigned `reports/fnb-buffet-cost-lab-signoff.md` + `reports/fnb-buffet-chef-ready-punchlist.md` — do not sell residual/HYBRID; Demo ✅ only after human sign (still not Pilot/`ga`). Line rollup remains 🟡 (UI/Demo/Pilot worst layers). Gate/BE/Edition/`mvp`/Sell unchanged.
- Mutation audit (FNB-AUD-01) is SCREEN/API — do not sell “full mutation audit” until UAT and SHOW.
