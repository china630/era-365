# F&B — Sprint / Wave Index

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)  
**Readiness:** [`Fnb-Product-Readiness-Matrix.md`](./Fnb-Product-Readiness-Matrix.md)  
**AC Matrix:** [`Fnb-Implementation-Matrix.md`](./Fnb-Implementation-Matrix.md)

**Unified staff auth PR #227 audit (2026-12-26):** `UNIFIED-AUTH-01` API deepen; AC-*-AUTH-UNIFIED 🟡 ([Industry IM](./Industry-Unified-Auth-Implementation-Matrix.md)). No Scaffold ✅ / SHOW. Gate/Pilot/edition yaml unchanged. `era-readiness-matrix` N/A.

**2026-12-30 (PR #273 merged `master` `6125f74cf`, checklist 1–6 post-merge):** FNB-WEB-PR5 on trunk; jest **352** + integration **41**; no Scaffold ✅ / Gate/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

Header honesty = **Product Readiness** rollup (not «all ✅»).  
Current rollup: Gate ✅ (scaffold only) · BE ✅ · UI 🟡 · Sell: do not claim GA — pilot open  
**2026-12-30 (orchestrator PR #271 `f803dac4e` closeout):** checklist 1–6 — orch structure + workforce FNB internal service-token routing; merge `master` #257; **no Scaffold ✅** / Gate/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.  
**Staff access cards (2026-12-20):** FNB-CARD-01 API/SCREEN. MSR/RFID + PIN fallback. No Scaffold ✅. Rollup stays 🟡. `fnb.yaml` untouched. `era-readiness-matrix` N/A.  
**Elektra till modes (2026-12-20):** FNB-HALL-01 and FNB-DESKTOP-01 API/SCREEN. Default Elektra, Classic switchable. Shelled web pages keep the mode toggle in the left header slot. No Scaffold ✅. Rollup stays 🟡. `fnb.yaml` untouched. `era-readiness-matrix` N/A.  
**2026-12-31 (PR #285 FNB-WEB-PR6A head `33e88536b`):** checklist 1–6 — §28.3.5 legacy until orch row; admin i18n; CI **33/33**; no Scaffold ✅ / Gate/Sell / `fnb.yaml` unchanged; rollup **🟡**; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.
**2026-12-30 (PR #285 FNB-WEB-PR6A post-merge `master`):** stock write-off §28/ADR 25.7; merge `origin/master`; rollup **🟡**.
**2026-12-30 (PR #281 FNB-WEB-PR6 head `b950564fb4`):** checklist 1–6 — merge `origin/master`; cross-outlet §22 engineering + manager queue UI; jest **356** + integration **52**; no Scaffold ✅ / Gate/Sell / `fnb.yaml` unchanged; rollup **🟡**; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #273 FNB-WEB-PR5 verify `3e5c0dced` / head `1f87deba7`):** checklist 1–6 — merge master #274+#243; PR4 ticket `managerRequestHistory`; jest **352** + integration **41**; CI **30/30**; no Scaffold ✅ / Gate/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #273 FNB-WEB-PR5 closeout `e501fd372`):** checklist 1–6 — atomic tx + integration **23**; desktop guards; merge `master` #271; real orch E2E; jest **342**; no Scaffold ✅ / Gate/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #273 FNB-WEB-PR5 closeout `eadbd766a`):** checklist 1–6 — merge `master` (#267); i18n guard toasts; browser lab E2E az/ru; jest **341**; CI **30/30**; no Scaffold ✅ / Gate/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #273 FNB-WEB-PR5 closeout `8ed04e79f`):** checklist 1–6 — COVERAGE/IM/PRM/UI board; three-button approval UI + Postgres integration; jest **335**; browser UAT / 19.13 **NOT RUN**; no Scaffold ✅ / Gate/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #273 FNB-WEB-PR5 closeout `bbbcab741`):** checklist 1–6 reaffirmed — acceptance docs `2569d2c78`; CI hygiene `54bd916b2` design tokens + `bbbcab741` Baku `bakuDateTimeDisplay`/`bakuTimeLabel`; jest **313**; browser UAT **NOT RUN**; no Scaffold ✅ / Gate/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #262 outlet-scoped PLU review R1 `1834e1243`):** FNB-03 deepen — till PLU/menu per outlet, offline v3, new POS ticket outlet, daily board scope, desktop 0.1.5 catalog. No Scaffold ✅. Rollup **🟡**. Gate/Pilot/`fnb.yaml` unchanged. `era-readiness-matrix` N/A.

**2026-12-30 (PR #254 merge `6caf248a9` + master #255):** Kit PR branch absorbed FNB-WEB-PR1; COVERAGE UNIFIED-AUTH **#254 + #255**; IM/PRM already on master. **🟡**; Gate/Pilot/`fnb.yaml` unchanged. not Scaffold ✅. `check:acceptance` + `:strict`. `era-readiness-matrix` N/A.
**2026-12-30 (PR #257 review r10 closeout):** checklist 1–6 — `tsconfig.json` exclude load-check script; `tsc` + build green; no Scaffold ✅ / Gate/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.
**2026-12-30 (PR #257 review r9 closeout):** checklist 1–6 — Nest `fire-course` boot, unsent fire blocks nav, `nest:load-check` CI; jest **310** + integration **17**; no Scaffold ✅ / Gate/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.
**2026-12-30 (PR #257 review r8 closeout `4a9315996`):** checklist 1–6 — PIN outlet switch + ⋮ garson/kds/print-queue; jest **306**; no Scaffold ✅ / Gate/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.
**2026-12-30 (PR #257 merge master closeout `27c89be2a`):** checklist 1–6 — FNB-WEB-PR2 + trunk #256/#258; jest **300** + integration **17**; **no Scaffold ✅** / Gate/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.
**2026-12-30 (PR #274 FNB-WEB-PR4 closeout `d4ab6df5a`):** checklist 1–6 — COVERAGE proof **346**; merge `origin/master` `a8dd89f41`; IM/PRM/Sprint; CI **30/30**; **no Scaffold ✅** / Gate/Pilot/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.
**2026-12-30 (PR #274 FNB-WEB-PR4 round-3 closeout `9a12cfa4c`):** checklist 1–6 — COVERAGE actors R3; IM/PRM/Sprint/UI board; merge `master`; **no Scaffold ✅** / Gate/Pilot/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.
**2026-12-30 (PR #274 FNB-WEB-PR4 acceptance closeout `1489944ec`):** checklist 1–6 — COVERAGE `FNB-WEB-PR4`; IM/PRM/Sprint/UI board; round-2 + design-token CI fix; **no Scaffold ✅** / Gate/Pilot/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.
**FNB-WEB-PR4 (2026-12-30):** Spec PR 4 period checks, dashboard, guest/public menu, printer header — API/SCREEN. Cloud browser UAT artifacts; field sign-off open. No Scaffold ✅. Rollup stays 🟡.
**FNB-WEB-PR3 (2026-12-30):** Spec PR 3 §23 kitchen fire + print — API/SCREEN. Structured relay render, desktop 0.2.0, catalog v9, claim-once print-relay. No Scaffold ✅. Rollup stays 🟡. `fnb.yaml` untouched. `era-readiness-matrix` N/A.
**2026-12-30 (PR #254 merge `6caf248a9` + master #255):** Kit PR branch absorbed FNB-WEB-PR1; COVERAGE UNIFIED-AUTH **#254 + #255**; IM/PRM already on master. **🟡**; Gate/Pilot/`fnb.yaml` unchanged. No Scaffold ✅. `check:acceptance` + `:strict`. `era-readiness-matrix` N/A.

**FNB-WEB-PR1 (2026-12-30):** Spec PR 1 new web POS foundation + NO-GO remediation — API/SCREEN. No Scaffold ✅. Rollup stays 🟡. `fnb.yaml` untouched. `era-readiness-matrix` N/A.
**Desktop 0.1.5 (2026-12-29):** FNB-DESKTOP-01 API/SCREEN — standalone auth hotfix + Wails bindings in release CI. No Scaffold ✅. Rollup stays 🟡. `fnb.yaml` untouched. `era-readiness-matrix` N/A.
**Desktop 0.1.4 (2026-12-20):** FNB-DESKTOP-01 API/SCREEN after shift, X/Z, gün sonu, and update check. No Scaffold ✅. Rollup stays 🟡. `fnb.yaml` untouched. `era-readiness-matrix` N/A.
**Desktop 0.1.3 (2026-12-20):** FNB-DESKTOP-01 API/SCREEN after kitchen routing and network print. No Scaffold ✅. Rollup stays 🟡. `fnb.yaml` untouched. `era-readiness-matrix` N/A.
**Desktop 0.1.2 (2026-12-20):** FNB-DESKTOP-01 API/SCREEN after payments and fiscal. No Scaffold ✅. Rollup stays 🟡. `fnb.yaml` untouched. `era-readiness-matrix` N/A.
**Desktop 0.1.0 (2026-12-11):** FNB-DESKTOP-01 API/SCREEN. No Scaffold ✅. Rollup stays 🟡. `fnb.yaml` untouched. `era-readiness-matrix` N/A.
**Event token (2026-12-10):** production outlet sync uses only `SATELLITE_EVENT_SERVICE_TOKEN`. No new Scaffold ✅. Does not change the rollup. `fnb.yaml` untouched. `era-readiness-matrix` N/A.
**Native handlers (2026-11-26):** public Nest wrappers are invoked. No Gate / Pilot / Sell / `fnb.yaml` change.

---

## Wave board

| Wave | Gate | AC rollup (from Matrix) | Pilot-ready | Notes / log |
|------|------|-------------------------|-------------|-------------|
| W0 baseline | gate[x] | ✅ | [ ] | reports/fnb-stage-W0-signoff.md scaffold-gate-pass; Green-BE negative specs |
| W1 honesty | gate[ ] | ✅ | [ ] | Close P0 residuals; UAT lab signoff |

## Backlog

| ID | Item | Status | Proof |
|----|------|--------|-------|
| S-1 | Stage-gate script green + signoff | [~] | `scripts/run-fnb-stage-gate.mjs` |
| S-2 | Pilot lab UAT-SMOKE signed | [ ] | `era-fnb-pos/doc/UAT-SMOKE.md` |
| S-3 | Field / customer sign-off | [ ] | — |
| S-RBAC | F&B RBAC Variant A + custom roles | [~] | AC-FNB-RBAC 🟡; `/admin/access` clone; system seed; UAT open — not Pilot |
| S-BUFFET | Buffet Planner module (`fnb_buffet_planner`) | [~] | FNB-BUFFET-01 API/SCREEN; WP0–WP8 + second-pass + tail (modal kind, Spawn-free); staging NAFTANI rename; UAT FB-5 unsigned; `mvp` |
| S-BUFFET-COST | Buffet cost attribution (HYBRID / residual) + staff overlap + management covers | [ ] | Waves 1–6 + Phase A–D + chef-ready + WP0–WP8 + second-pass + tail API/SCREEN; punchlist open/unsigned; C3 won't-do; C8 = future RBAC; not sellable |
| S-OUTLET | Multi-outlet create + caps + Elektra gate | [~] | FNB-09 / FB-OUTLET-01; **CP→F&B materialize (3А)** create/update/delete + SHARED/select-outlet errors; staging RESTAURANT→NAFTANI; UAT open — not SHIPPED |
| S-AUD | Mutation audit Layer A belt (ecosystem standard) | [~] | FNB-AUD-01 / AC-FNB-AUD 🟡; Wave B PAY/DISCOUNT/ROOM_CHARGE/DEFER_HUB + PosShift; Wave E compound `(organizationId, createdAt)` 2026-10-29; hash-chain deferred; UAT open — not SHIPPED; out of BE/SHOW rollup; Gate/Pilot/edition unchanged |
| S-CEDVEL | Weekly staff cədvəl (WEEK_PERSON) | [~] | FNB-CEDVEL-01 / AC-FNB-CEDVEL 🟡; `/admin/cedvel` last before Settings; PIN StaffRoster separate; UAT open — not SHIPPED/SHOW; out of BE/SHOW rollup; Gate/Pilot/edition unchanged |
| S-CARD | Staff access cards (MSR/RFID) + PIN fallback | [~] | FNB-CARD-01 / AC-FNB-CARD 🟡; `/pin` + `/admin/roster` + desktop; HMAC + last4; UAT open — not SHIPPED/SHOW; out of BE/SHOW rollup; Gate/Pilot/edition unchanged |
| S-HALL | Nafta hall till (grid, limit, X, handover) | [~] | FNB-HALL-01 API/SCREEN; Elektra default + Classic switchable; **2026-12-29** table re-review `43a0e8c60` (exact codes, route P2002, grid auto-place, saving busy); UAT FB-HALL-01 open — not SHIPPED/SHOW; out of BE rollup; Gate/Pilot/edition unchanged |
| S-STAGE1 | Stage 1 full web (v4 fiscal/pay/hub/day-close) | [~] | FNB-STAGE1-01 / AC-FNB-STAGE1 🟡; residual close (split/PWA/Garson/portions/CRM/labor); UAT-FNB-STAGE1 unsigned — not SHIPPED/SHOW; out of BE rollup; Gate/Pilot/edition/`fnb.yaml` unchanged |
| S-WEB-PR1 | New web POS spec PR 1 (foundation) | [~] | FNB-WEB-PR1 API/SCREEN; spec §26 + §19 partial; `fnb-web-pr1` + clock-in tests; UAT open — not SHIPPED/SHOW; out of BE rollup; Gate/Pilot/edition/`fnb.yaml` unchanged |
| S-WEB-PR2 | New web POS spec PR 2 (header, menu, hall, pay/cash) | [~] | FNB-WEB-PR2 API/SCREEN; r9 unsent-fire nav guard + `nest:load-check`; r8 PIN/overflow; merge `27c89be2a`; jest **310** + integration **17**; browser UAT NOT RUN — not SHIPPED/SHOW; out of BE rollup; Gate/Pilot/edition/`fnb.yaml` unchanged |
| S-WEB-PR3 | New web POS spec PR 3 (§23 kitchen/print) | [~] | FNB-WEB-PR3 API/SCREEN; ADR Accepted 2026-12-30; `42d69643e` merge `master` #258 + PR3/#258 outlet guards + catalog v10; prior `a2b6783ee`/`f0f26b0de` relay proof; browser UAT open — not SHIPPED/SHOW; out of BE rollup; Gate/Pilot/edition/`fnb.yaml` unchanged |
| S-WEB-PR4 | New web POS spec PR 4 (§12.3 checks + §24 dashboard/guest/menu) | [~] | FNB-WEB-PR4 API/SCREEN; `d4ab6df5a` + trunk `6125f74cf` queue history on check card; jest **352** + integration **41**; PR #274 browser UAT az/ru — field sign-off open — not SHIPPED/SHOW; Gate/Pilot/edition/`fnb.yaml` unchanged |
| S-WEB-PR5 | New web POS spec PR 5 (§21 approvals / ADR 25.1) | [~] | FNB-WEB-PR5 API/SCREEN; merged `master` #273 `6125f74cf`; integration **41**; jest **352**; signed UAT / 19.13 open — not SHIPPED/SHOW; Gate/Pilot/edition/`fnb.yaml` unchanged |
| S-WEB-PR1A | Multi-outlet staff (spec PR 1а) | [~] | FNB-WEB-PR1A r7: roster pre-write outlet guard + CP rollback; backfill `cp_revision` write-back; pending actor (no elevated on 403); r6 actor-gated orch + §27.5 scan — not SHIPPED/SHOW; Gate/Pilot/edition/`fnb.yaml` unchanged |
| S-DESKTOP | Windows desktop 0.2.0 (device, hall, payments/fiscal, kitchen print/relay, shift/X/Z; PR 1б staff login PR #267) | [~] | FNB-DESKTOP-01: PR #267 r5 staff restore + trunk #257/#262 on branch; catalog #262 + new-mode web on merged API; jest **336** + integration **17**; vitest restore + Go race; UAT unsigned; no Scaffold ✅; Gate/Pilot/edition/`fnb.yaml` unchanged |

Markers: `[ ]` · `[~]` · `[x]` · `[blocked]` · Gate: `gate[x]`

**2026-12-30 (PR #267 merge master `f92806a2b`):** absorbed trunk #257 FNB-WEB-PR2 + #262 outlet PLU + prior #256/#258; COVERAGE union; doc conflicts merged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A; `fnb.yaml` untouched.

**2026-12-30 (PR #267 desktop PR 1б review r5 B1 + checklist 1–6):** COVERAGE/IM/PRM/Sprint/UI board; stable restore poll; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A; `fnb.yaml` untouched.

**2026-12-30 (PR #267 desktop PR 1б review r4 B1 + checklist 1–6):** COVERAGE `fnb.md` FNB-DESKTOP-01 r4; IM 🟡 no Scaffold ✅; PRM rollup 🟡; UI board SCREEN; Sprint S-DESKTOP `[~]`; `fnb.yaml` untouched; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #267 desktop PR 1б review r3 + checklist 1–6):** COVERAGE `fnb.md` FNB-DESKTOP-01; IM 🟡 no Scaffold ✅; PRM rollup 🟡; UI board SCREEN; Sprint S-DESKTOP `[~]`; `fnb.yaml` untouched; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #267 desktop PR 1б review r2):** restart reconnect, session revoke, course-0 hold on send/switch, race tests, vitest `kitchenSend` — S-DESKTOP `[~]` unchanged; IM/PRM/Coverage/spec/ADR synced; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #267 desktop PR 1б closeout checklist):** checklist 1–6 — COVERAGE `fnb.md` FNB-DESKTOP-01; IM 🟡 no Scaffold ✅; PRM rollup 🟡; UI board SCREEN; Sprint S-DESKTOP `[~]`; `fnb.yaml` untouched; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #262 review R4 `1106f5fa5` closeout):** checklist 1–6 — restore `master` finance lock + orch Prisma generated; `8f3172b90` design tokens; COVERAGE/IM/PRM sync; no Gate/Sell/`fnb.yaml`; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #262 review R3 merge `ce11c7992` closeout):** checklist 1–6 — COVERAGE FNB-03 R3 actor; IM/PRM closeout rows; jest **330** + `nest:load-check`; no Scaffold ✅ / Gate/Sell/`fnb.yaml` change; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #262 review R2 `97c02eb3e` closeout):** checklist 1–6 — `api-utils` P2002/500 fallback; COVERAGE naming classic/new POS; IM/PRM notes; no Gate/Sell/`fnb.yaml` change; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #262 review R1 closeout):** checklist 1–6 — COVERAGE FNB-03 actors + FNB-DESKTOP-01 catalog; IM residual + negative index; PRM rollup **🟡** unchanged; Sprint note above; UI board SCREEN unchanged; no Scaffold ✅ / Gate/Pilot/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #256 merge master closeout `42d69643e`):** checklist 1–6 — merge PR #258; COVERAGE/IM/PRM; catalog v10; no Scaffold ✅ / Gate/Sell / `fnb.yaml` change; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #256 r6 closeout `a2b6783ee`):** checklist 1–6 — merge master; ADR Accepted; COVERAGE/IM/PRM/Sprint/UI board; no Scaffold ✅ / Gate/Sell / `fnb.yaml` change; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #256 r5 closeout `f0f26b0de`):** checklist 1–6 — monotonic relay seq + desktop outcome rules; COVERAGE/IM/PRM/Sprint/UI board; no Scaffold ✅ / Gate/Sell / `fnb.yaml` change; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #256 r4 closeout `ea771f796`):** checklist 1–6 — §23.3.8 `printer_unreachable`-only auto-retry; COVERAGE/IM/PRM/Sprint; no Scaffold ✅ / Gate/Sell / `fnb.yaml` change; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #256 FNB-WEB-PR3 review closeout `87af826a7`):** checklist 1–6 — idempotency, §23.3.1a, precheck, i18n; no Scaffold ✅ / Gate/Sell / `fnb.yaml` change; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #256 FNB-WEB-PR3 r2 closeout `3d9a9abb4`):** checklist 1–6 — review r2 COVERAGE/IM/PRM/Sprint/UI board; structured relay; no Scaffold ✅ / Gate/Sell / `fnb.yaml` change; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #256 FNB-WEB-PR3 closeout):** checklist 1–6 — COVERAGE/IM/PRM/Sprint/UI board; no Scaffold ✅ / Gate/Sell / `fnb.yaml` change; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #258 FNB-WEB-PR1A r8 acceptance `62c99799c`):** checklist 1–6 — COVERAGE `FNB-WEB-PR1A` proof CI note; IM/PRM 🟡 unchanged; Gate/Pilot/edition/`fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #258 FNB-WEB-PR1A r7 acceptance `2e465e181`):** checklist 1–6 — COVERAGE `fnb.md` FNB-WEB-PR1A API/OpsUI actors; IM/PRM 🟡 (no Scaffold ✅); UI board r7 changelog; Gate/Pilot/edition/`fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #258 FNB-WEB-PR1A r6 acceptance `e14bdc7af`):** checklist 1–6 — COVERAGE `fnb.md` FNB-WEB-PR1A actors; IM/PRM 🟡 (no Scaffold ✅); UI board r6 changelog; Gate/Pilot/edition/`fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #258 FNB-WEB-PR1A r5 closeout `3d550f538`):** checklist 1–6 — COVERAGE/IM/PRM/Sprint for review r5; no Scaffold ✅ / Gate/Pilot/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #258 FNB-WEB-PR1A r4 closeout `234773878`):** superseded by r5 row above.

**2026-12-30 (PR #258 FNB-WEB-PR1A r2 closeout `bd3ef9ea6`):** superseded by r4 row above.

**2026-12-30 (PR #258 FNB-WEB-PR1A r1 closeout):** initial wave; superseded by r2 row above.


**2026-12-30 (PR #255 narrow `ab510bc1b` closeout):** checklist 1–6 — ADR deferred float; COVERAGE/IM/PRM synced; no Gate/Sell change; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (PR #255 final `f755eede5` closeout):** checklist 1–6 — COVERAGE deepen + merge `master`; nest-request-tenant guard PASS; full fnb jest; no Scaffold ✅ / Gate/Sell/`fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (FNB-WEB-PR2 UX acceptance closeout PR #257 `39ab528d5`):** checklist 1–6 — COVERAGE/IM/PRM/Sprint/UI board; **no Scaffold ✅** / Gate/Pilot/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (FNB-WEB-PR2 post-r3 acceptance closeout PR #257 `7f4397d36`):** checklist 1–6 — COVERAGE/IM/PRM/Sprint/UI board; **no Scaffold ✅** / Gate/Pilot/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (FNB-WEB-PR2 r3 acceptance closeout PR #257 `e9c5199d1`):** checklist 1–6 — COVERAGE/IM/PRM/Sprint/UI board r3; **no Scaffold ✅** / Gate/Pilot/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (FNB-WEB-PR2 r2 acceptance closeout PR #257 `74d360076`):** checklist 1–6 — COVERAGE/IM/PRM/Sprint/UI board r2; **no Scaffold ✅** / Gate/Pilot/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (FNB-WEB-PR2 acceptance closeout PR #257):** checklist 1–6 — COVERAGE `FNB-WEB-PR2`; IM/PRM/UI board/Sprint S-WEB-PR2; **no Scaffold ✅** / Gate/Pilot/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-30 (FNB-WEB-PR1 acceptance closeout):** checklist 1–6 — COVERAGE `FNB-WEB-PR1` + unified auth/card actors; IM §19 tracker + proof index; PRM UI row; UI board + changelog; Sprint S-WEB-PR1; no Scaffold ✅ / Gate/Pilot/Sell / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-29 (table create re-review closeout):** checklist 1–6 — COVERAGE FNB-03 actors + FNB-HALL-01 notes; IM/PRM negative-path index; Sprint S-HALL; UI board deepen; no Scaffold ✅ / Gate/Pilot/Sell / `fnb.yaml` unchanged; `check:acceptance:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-28 (PR1 CP→F&B outlet sync closeout):** checklist 1–6 — COVERAGE FNB-09 + orch CP-STRUCTURE/CP-OUTLET; IM/PRM/UI board/Sprint aligned; no Scaffold ✅ / not SHOW / `fnb.yaml` unchanged; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-20 (staff access cards closeout):** checklist 1–6 — COVERAGE FNB-CARD-01 API/SCREEN (OpsUI `/pin` + switch, SatAdmin `/admin/roster`, desktop till); IM AC-FNB-CARD 🟡 out of BE rollup (no PRD AC); PRM Gate/BE ✅ UI/Demo 🟡 Pilot `[ ]` `mvp` Sell unchanged; UI board SCREEN not SHOW; Sprint S-CARD [~]; `fnb.yaml` untouched; `era-readiness-matrix` N/A.

**2026-12-29 (PR #250 `d4452a2bf` integration closeout):** checklist 1–6 — COVERAGE `UNIFIED-AUTH-01` + FNB-AUD-01 (Postgres integration proof); Industry IM AC-FNB-AUTH-UNIFIED 🟡; Fnb IM AC-FNB-AUD 🟡; PRM rollup **🟡** unchanged; Gate/Sell/`fnb.yaml` untouched; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-29 (PR #250 `943d1b027` closeout):** checklist 1–6 — COVERAGE `UNIFIED-AUTH-01`, FNB-CARD-01, FNB-AUD-01; IM/PRM AC-FNB 🟡 (reference tenant + jest negatives; no Scaffold ✅); Gate/Sell/`fnb.yaml` unchanged (rollup **🟡**); `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-29 (desktop 0.1.5 closeout):** checklist 1–6 — COVERAGE FNB-DESKTOP-01 + UNIFIED-AUTH-01 desktop actor; IM/PRM 🟡 out of BE rollup; UI board SCREEN not SHOW; Sprint S-DESKTOP [~]; `check:acceptance` + `:strict` PASS; `fnb.yaml` untouched; `era-readiness-matrix` N/A.

**2026-12-20 (Elektra till modes closeout):** checklist 1–6 — COVERAGE FNB-HALL-01 / FNB-09 / FNB-DESKTOP-01 API/SCREEN; IM (no AC) 🟡 out of BE rollup; PRM Gate/BE ✅ UI/Demo 🟡 Pilot `[ ]` `mvp` Sell unchanged; UI board SCREEN not SHOW; Sprint S-HALL / S-DESKTOP [~]; `fnb.yaml` untouched; `era-readiness-matrix` N/A. Re-verified after the shelled-page toggle moved to the left header slot; statuses unchanged.

**2026-12-20 (desktop 0.1.4 closeout):** checklist 1–6 — COVERAGE FNB-DESKTOP-01 API/SCREEN; IM (no AC) 🟡 out of BE rollup; PRM Gate/BE ✅ UI/Demo 🟡 Pilot `[ ]` `mvp` Sell unchanged; UI board SCREEN not SHOW; Sprint S-DESKTOP [~]; `fnb.yaml` untouched; `era-readiness-matrix` N/A.

**2026-12-20 (desktop 0.1.3 closeout):** checklist 1–6 — COVERAGE FNB-DESKTOP-01 API/SCREEN; IM (no AC) 🟡 out of BE rollup; PRM Gate/BE ✅ UI/Demo 🟡 Pilot `[ ]` `mvp` Sell unchanged; UI board SCREEN not SHOW; Sprint S-DESKTOP [~]; `fnb.yaml` untouched; `era-readiness-matrix` N/A.

**2026-12-20 (desktop 0.1.2 closeout):** checklist 1–6 — COVERAGE FNB-DESKTOP-01 API/SCREEN; IM (no AC) 🟡 out of BE rollup; PRM Gate/BE ✅ UI/Demo 🟡 Pilot `[ ]` `mvp` Sell unchanged; UI board SCREEN not SHOW; Sprint S-DESKTOP [~]; `fnb.yaml` untouched; `era-readiness-matrix` N/A.

**2026-12-11 (desktop 0.1.0 closeout):** checklist 1–6 — COVERAGE FNB-DESKTOP-01 API/SCREEN; IM (no AC) 🟡 out of BE rollup; PRM Gate/BE ✅ UI/Demo 🟡 Pilot `[ ]` `mvp` Sell unchanged; UI board SCREEN not SHOW; Sprint S-DESKTOP [~]; `fnb.yaml` untouched; `era-readiness-matrix` N/A.

**2026-12-03 (closeout re-verify):** checklist 1–6 — COVERAGE/IM/PRM/UI-board/Sprint aligned; AC-FNB-STAGE1 🟡 SCREEN; Gate/BE ✅ UI/Demo 🟡 Pilot `[ ]` `mvp`; `fnb.yaml`/`hotel.yaml` untouched; `check:acceptance` + `:strict` PASS; `era-readiness-matrix` N/A.

**2026-12-03:** Stage1 residual close — engineering thin follow-ups landed; still API/SCREEN / AC 🟡 / UAT unsigned; Gate/BE/Demo/Pilot/Edition/Sell unchanged; `fnb.yaml` untouched. `era-readiness-matrix` skipped.

**2026-12-03:** Stage1 v4 deepen + second-pass closeout — COVERAGE FNB-STAGE1-01 API/SCREEN (OpsUI Floor+Orders+sales); IM AC-FNB-STAGE1 🟡; PRM UI SCREEN 🟡 not SHOW; Gate/BE/Demo/Pilot/Edition/Sell unchanged; `fnb.yaml` untouched. `era-readiness-matrix` skipped.

**2026-11-10:** FNB-HALL-01 room number kept on the linked guest. Still API/SCREEN, no Scaffold ✅, UI 🟡 not SHOW. Gate/Pilot/edition/Sell unchanged. `fnb.yaml` untouched. `era-readiness-matrix` skipped.

**2026-11-10:** FNB-HALL-01 slip completed (day number, 8-char code, precheck, floor room charge). Still API/SCREEN, no Scaffold ✅, UI 🟡 not SHOW. Gate/Pilot/edition/Sell unchanged. `fnb.yaml` untouched. `era-readiness-matrix` skipped.

**2026-11-10:** FNB-HALL-01 second pass — orders slip, room-charge slip, empty limit blocked. Still API/SCREEN, no Scaffold ✅, UI 🟡 not SHOW. Gate/Pilot/edition/Sell unchanged. `fnb.yaml` untouched. `era-readiness-matrix` skipped.

**2026-11-10:** FNB-HALL-01 receipt tape, tile move, three sheets. Still API/SCREEN, no Scaffold ✅, UI 🟡 not SHOW. Gate/Pilot/edition/Sell unchanged. `fnb.yaml` untouched. `era-readiness-matrix` skipped.

**2026-11-09:** FNB-HALL-01 journal + slips — still API/SCREEN, no Scaffold ✅, UI 🟡 not SHOW. Gate/BE/Demo/Pilot/Edition/Sell unchanged. `fnb.yaml` `pilot_ready: false`. `era-readiness-matrix` skipped.

**2026-11-09:** FNB-HALL-01 hall till — COVERAGE API/SCREEN; no Scaffold ✅; PRM UI 🟡 not SHOW; Gate/BE/Demo/Pilot/Edition/Sell unchanged; `fnb.yaml` untouched. `era-readiness-matrix` skipped.

**2026-11-05:** FNB-CEDVEL-01 weekly cədvəl closeout — COVERAGE API/SCREEN; IM AC-FNB-CEDVEL 🟡 out of BE rollup; PRM UI SCREEN 🟡 not SHOW; Gate/BE/Demo/Pilot/Edition/Sell unchanged; `fnb.yaml` `mvp` / `pilot_ready: false` untouched. Second-pass RBAC/binding harden — same statuses. `era-readiness-matrix` skipped (no consumer API/% flip).

**2026-11-06:** FNB-CEDVEL-01 UX deepen (click-cell, week chrome, copy week) — still SCREEN / AC 🟡 / not SHOW; Gate/Pilot/edition/Sell unchanged; second-pass copy guard — same statuses; `era-readiness-matrix` skipped.

**2026-11-10:** Cedvel IA — last before Settings; P2002-safe binding/week; settings collapsed; sequential load. Still SCREEN / AC 🟡; Gate/Pilot/edition/Sell unchanged; `era-readiness-matrix` skipped.
**2026-10-30:** Buffet Hotel/HR S2S fix — peer-first guest-nights + hub/parent hotel org; HR leadership hub/parent+self; Settings Finance URL only; honesty toasts. Status unchanged API/SCREEN; `S-BUFFET` [~] / `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp`; **no** Demo ✅ / SHOW / SHIPPED. `era-readiness-matrix` skipped.
**2026-10-29:** Buffet UI playbook pass — NavItemGroup sentence-case + collapse; PageHeader.actions; filter gutters; template composition modal; norms hideLabel; Maya KPI always; Settings integration URLs (Finance/Hotel/Orch). Status unchanged API/SCREEN; `S-BUFFET` [~] / `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp`; **no** Demo ✅ / SHOW / SHIPPED. `era-readiness-matrix` skipped.
**2026-10-29:** WP0–WP8 tail closeout — Spawn-free AZ/RU; template modal kind; select-outlet Nöqtə; kill rename-if-no-NAFTANI; staging RESTAURANT→NAFTANI. COVERAGE/IM/PRM status unchanged API/SCREEN; `S-BUFFET`/`S-OUTLET` [~] / `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp` untouched; **no** Demo ✅ / SHOW / SHIPPED / Scaffold ✅. Droplet UI still needs image deploy. `era-readiness-matrix` skipped.
**2026-10-29:** WP0–WP8 second-pass closeout — locale sync toasts (not EN API body); section PageHeader; AZ/RU chef leftovers; Maya blocked honesty. COVERAGE/IM/PRM status unchanged API/SCREEN (UI 🟡 SCREEN); `S-BUFFET` [~] / `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp` untouched; **no** Demo ✅ / SHOW / SHIPPED / Scaffold ✅. `era-readiness-matrix` skipped.
**2026-10-29:** WP0–WP8 chef product closeout — BuffetPageChrome/CTAs, AZ chef i18n, templates list+modal, week-primary, accordion+hide till, sync honesty, ADR/UAT honesty. COVERAGE/IM/PRM status unchanged API/SCREEN (UI 🟡 SCREEN); `S-BUFFET` [~] / `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp` untouched; **no** Demo ✅ / SHOW / SHIPPED / Scaffold ✅. `era-readiness-matrix` skipped (no consumer API level / M16 flip).
**2026-10-29:** FNB-09 second-pass closeout — till API/UI guards + UAT FB-OUTLET-01 expanded; COVERAGE/IM/PRM status unchanged API/SCREEN; `S-OUTLET` [~]; `fnb.yaml` `mvp` untouched; **no** Demo ✅ / SHOW / SHIPPED. `era-readiness-matrix` skipped.
**2026-10-29:** Outlet capabilities + Elektra gate closeout (FNB-09) — COVERAGE actors Ops/SatAdmin SCREEN; IM no Scaffold ✅ (out of BE rollup); PRM UI 🟡 SCREEN / Gate·BE·Demo·Pilot·Edition·Sell unchanged; `S-OUTLET` [~]; `fnb.yaml` `mvp` untouched; UI board FNB-09 SCREEN. **no** Demo ✅ / SHOW / SHIPPED. `era-readiness-matrix` skipped (no consumer API level / M16 flip).
**2026-10-29:** C3 won't-do (Finance twin settings) — removed from backlog open list → § D non-goals; not a product gap.
**2026-10-29:** Buffet chef UX wave — submenu routes, template `kind`+spawn factor, hotel pax sync, management grid/eaters, Proqnoz/Normalar/Cost-run split. COVERAGE/IM/PRM SCREEN honesty; `S-BUFFET` [~] / `S-BUFFET-COST` `[ ]`; `fnb.yaml` untouched; **no** Demo ✅ / SHOW / SHIPPED. `era-readiness-matrix` skipped.
**2026-10-29:** Chef-ready polish closeout (B3/B5/B6 + C1/C2/C7/C9–C12) — COVERAGE/IM/PRM SCREEN honesty; backlog A/B mostly `[x]`; C8 = future RBAC; A9 punchlist blocked; `S-BUFFET-COST` `[ ]`; `fnb.yaml` untouched; **no** Demo ✅ / SHOW / SHIPPED. `era-readiness-matrix` skipped.
**2026-10-29:** Chef-ready WO1–10 implementation closeout — COVERAGE/IM/PRM SCREEN honesty; backlog A1–A8/B1/B2/B4/C4–C6 `[x]`; A9 punchlist blocked; `S-BUFFET-COST` `[ ]`; `fnb.yaml` untouched; **no** Demo ✅ / SHOW / SHIPPED. `era-readiness-matrix` skipped (catalog reuse ≠ M16).
**2026-10-29:** Chef-ready backlog ADR closeout (docs only) — COVERAGE changelog + IM proof link; status unchanged API/SCREEN; PRM/Sprint/`fnb.yaml` untouched; `era-readiness-matrix` skipped. Gaps open in [fnb-buffet-chef-ready-backlog.md](../adr/fnb/common/fnb-buffet-chef-ready-backlog.md) — not Demo ✅ / SHOW.
**2026-10-29:** Phase D second-pass closeout — status unchanged: COVERAGE API/SCREEN; IM no Scaffold ✅; PRM UI 🟡 SCREEN / Demo unsigned lab-only; Gate/BE/Pilot/Edition/Sell unchanged; `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp`. `era-readiness-matrix` skipped (M16 `[ ]`).
**2026-10-29:** Phase D lab demo seed closeout — COVERAGE API/SCREEN (+ lab seed note); IM no Scaffold ✅; PRM UI 🟡 SCREEN / Demo stays unsigned lab-only; Gate/BE/Pilot/Edition/Sell unchanged; `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp` untouched. `era-readiness-matrix` skipped (seed/docs only; M16 `[ ]`).
**2026-10-28:** Phase C second-pass closeout — status unchanged: COVERAGE API/SCREEN; IM no Scaffold ✅; PRM UI 🟡 SCREEN / sell unchanged; Finance PRM cross-product Phase C note; `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp`. `era-readiness-matrix` skipped (M16 `[ ]`).
**2026-10-28:** Phase C Finance polish closeout — COVERAGE API/SCREEN; IM no Scaffold ✅; PRM Gate/BE/Demo/Pilot/Edition/Sell unchanged (UI 🟡 SCREEN, not SHOW); `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp` untouched. UAT Phase C open. `era-readiness-matrix` skipped (UI-only; M16 `[ ]`).
**2026-10-28:** Phase B second-pass closeout — status unchanged: COVERAGE API/SCREEN; IM no Scaffold ✅; PRM UI 🟡 SCREEN / sell unchanged; `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp`. `era-readiness-matrix` skipped (M16 `[ ]`).
**2026-10-28:** Phase B chef UX closeout — COVERAGE API/SCREEN; IM no Scaffold ✅; PRM Gate/BE/Demo/Pilot/Edition/Sell unchanged (UI 🟡 SCREEN, not SHOW); `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp` untouched. UAT Phase B open. `era-readiness-matrix` skipped (UI-only; M16 `[ ]`).
**2026-10-28:** Phase A second-pass closeout — status unchanged: COVERAGE API/SCREEN; IM no Scaffold ✅; PRM UI 🟡 SCREEN / sell unchanged; `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp`. `era-readiness-matrix` skipped (M16 `[ ]`).
**2026-10-28:** Phase A hybrid-handoff closeout — COVERAGE API/SCREEN; IM no Scaffold ✅; PRM Gate/BE/Demo/Pilot/Edition/Sell unchanged (UI 🟡 SCREEN, not SHOW); `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp` untouched. UAT chef path open. `era-readiness-matrix` skipped (M16 stays `[ ]`, no consumer API level flip).
**2026-10-28:** Closeout Wave 6 (+ second-pass: budget Run without wiping plan; covers-rollup hotel nights UI; forecast Refresh-only override) — COVERAGE API/SCREEN; IM no Scaffold ✅; PRM Gate/BE/Demo/Pilot/Edition/Sell unchanged (UI 🟡 SCREEN, not SHOW); `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp` untouched. UAT Wave 6 open. `era-readiness-matrix` skipped (M16 stays `[ ]`, no consumer API level flip).
**2026-10-28:** Wave 6 forecast pack + non-FOOD budget — COVERAGE API/SCREEN; `S-BUFFET-COST` `[ ]`; UAT Wave 6 open; `fnb.yaml` `mvp` untouched. Not SHIPPED/sellable.
**2026-10-28:** Wave 5 Finance HYBRID FOOD cost run + warehouse costClass/outlet scope + F&B deep-link — COVERAGE API/SCREEN; `S-BUFFET-COST` `[ ]`; Wave 6 open; `fnb.yaml` `mvp` untouched. UAT Wave 5 open.
**2026-10-28:** Closeout after Wave 4 second-pass (cost-run date order / lt-end bounds, Refresh-only AZN drafts, omit blank default COGS, OFF model hint) — status unchanged: COVERAGE API/SCREEN; IM no Scaffold ✅; PRM UI 🟡 SCREEN / sell unchanged; `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp`. `era-readiness-matrix` skipped (M16 `[ ]`).
**2026-10-28:** Closeout Wave 4 COMP/zero-price cost-run — COVERAGE API/SatAdmin SCREEN; IM no Scaffold ✅; PRM Gate/BE/Demo/Pilot/Edition/Sell unchanged (UI 🟡 SCREEN, not SHOW); `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp` untouched. UAT Wave 4 open. `era-readiness-matrix` skipped (M16 stays `[ ]`, no consumer API level flip).
**2026-10-28:** Wave 4 COMP/zero-price cost-run export + Cost run tab — COVERAGE API/SatAdmin SCREEN; `S-BUFFET-COST` `[ ]`; Finance HYBRID report still open; `fnb.yaml` `mvp` untouched. UAT Wave 4 open.
**2026-10-28:** Closeout Wave 3 staff meals + overlap — COVERAGE API/SatAdmin SCREEN; IM no Scaffold ✅; PRM Gate/BE/Demo/Pilot/Edition/Sell unchanged (UI 🟡 SCREEN, not SHOW); `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp` untouched. UAT Wave 3 open. `era-readiness-matrix` skipped (M16 stays `[ ]`, no consumer API level flip).
**2026-10-28:** Closeout after Wave 2 second-pass (outlet template sticky fix, slot delete/query, covers-rollup refresh) — status unchanged: COVERAGE API/SCREEN; IM no Scaffold ✅; PRM UI 🟡 SCREEN / sell unchanged; `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp`. `era-readiness-matrix` skipped (M16 `[ ]`).
**2026-10-28:** Closeout Wave 2 buffet template + management meals — COVERAGE API/SatAdmin SCREEN; IM no Scaffold ✅; PRM Gate/BE/Demo/Pilot/Edition/Sell unchanged (UI 🟡 SCREEN, not SHOW); `S-BUFFET-COST` `[ ]`; `fnb.yaml` `mvp` untouched. UAT Wave 2 open. `era-readiness-matrix` skipped (M16 stays `[ ]`, no consumer API level flip).
**2026-10-28:** Closeout Wave 1 buffet cost settings — COVERAGE API/SatAdmin SCREEN; IM no Scaffold ✅; PRM UI 🟡 SCREEN (settings); Sprint `S-BUFFET-COST` `[ ]`; editions `fnb.yaml` untouched (`mvp`, no sell). UAT `FNB-BUFFET-COST-01` draft open. `era-readiness-matrix` skipped (no consumer API level / DELIVERY % flip — M16 stays `[ ]`).
**2026-10-28:** Buffet cost Wave 1 settings (`S-BUFFET-COST` still `[ ]` until cost run UAT; `FNB-BUFFET-COST-01` API/SCREEN). Not sellable. Edition unchanged.
**2026-10-28:** Buffet cost attribution ADR + in-repo wave plan (`S-BUFFET-COST` `[ ]`, `FNB-BUFFET-COST-01` Doc). Not sellable. Edition unchanged.  
**2026-10-27:** Buffet Planner landed as module (not gate flip). Sell claim and `docs/editions/fnb.yaml` stay `mvp` / `pilot_ready: false`.
