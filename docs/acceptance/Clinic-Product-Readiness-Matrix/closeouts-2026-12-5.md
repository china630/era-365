**Closeout checklist (2026-12-31 ERA Acceptance Standard — PR #287 fiscal queue tenant):** (1) COVERAGE clinic/hotel/fnb/retail/auto/wholesale + orchestrator CP-TENANT-01; (2) IM AC-CLI-TENANT **🟡**; (3) PRM rollup **🟡** unchanged layers; (4) `clinic.yaml` untouched; (5) `check:acceptance` + `:strict`; (6) `era-readiness-matrix` N/A.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #254 merge `43e0efa8e` + master #253):** (1) COVERAGE `UNIFIED-AUTH-01` merged **PR #253 + #254** actors; (2) IM AC-CLI-TENANT / AC-CLI-AUTH-UNIFIED **🟡** (from #253, unchanged); (3) PRM Gate ✅ · BE ✅ · UI 🟡 · Demo 🟡 · Pilot `[ ]` · rollup **🟡**; (4) Sprint note — `clinic.yaml` unchanged; (5) `check:acceptance` + `:strict` PASS; clinic tests + `check:nest-request-tenant` PASS; (6) `era-readiness-matrix` N/A.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #253 `31ca64e3a` merge master + clinic guard):** (1) COVERAGE `UNIFIED-AUTH-01` / `CLI-PORTAL-V2` actors + API; (2) IM AC-CLI-TENANT / AC-CLI-PORTAL + Industry AC-CLI-AUTH-UNIFIED **🟡** (Nest enforce + integration controllers — not Scaffold ✅); (3) PRM Gate ✅ · BE ✅ · UI 🟡 · Demo 🟡 · Pilot `[ ]` · rollup **🟡** (repo CI guard deepen, not product Gate flip); (4) Sprint note — `clinic.yaml` sell unchanged; (5) `check:acceptance` + `:strict` PASS; (6) `era-readiness-matrix` N/A.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #253 `5e3beae7d` NO-GO fixes):** (1) COVERAGE `UNIFIED-AUTH-01` + `CLI-BOOKING-01` actors/API deepen; (2) IM AC-CLI-TENANT + AC-CLI-BOOKING + Industry AC-CLI-AUTH-UNIFIED **🟡** (extra-ticket ALS, entrypoints, procedure-validate **400** — not Scaffold ✅); (3) PRM Gate ✅ · BE ✅ · UI 🟡 · Demo 🟡 · Pilot `[ ]` · rollup **🟡**; (4) Sprint note only — Gate/sell/`clinic.yaml` unchanged; (5) `check:acceptance` + `:strict` PASS; (6) `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #253 clinic SHARED tenant binding):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. AC-CLI-TENANT + AC-CLI-AUTH-UNIFIED stay 🟡 (field two-org UAT open; Nafta = SHARED single org — not multi-tenant sell). Rollup stays 🟡. not Scaffold ✅. `docs/editions/clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-29 CLI-57 checkout morning duration + care-team, PR #242):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays **SCREEN** (`PackageAssignModal` morning slot budget = shared pure cap with server; `procedureDurationMinByCode`; no field UAT) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. No Scaffold ✅. Proof: `checkout-morning-stay-cap-server-parity.spec.ts` + related unit negatives. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-24 CLI-57 startHm first day, PR #210 `5047f9c78`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays **SCREEN** (seating engine rule; same modals) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-24 CLI-57 assign fixes PR #210):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays **SCREEN** (ledger/seating honesty; same modals) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 PR #198 merged to `dev`, `2f6e63ceb`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Merged #198; rollup stays 🟡. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 PR #198 merge `origin/dev`, `1d169df70`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Dev carry-in (finance/lab) does not lift clinic Demo/Pilot/sell. Rollup stays 🟡. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 CLI-57 lifecycle room test, PR #198 `346736545`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CI test only (no product delta). Rollup stays 🟡. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 CLI-57 bug 807 tail, PR #198 `8b2ebd0aa`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-51/CLI-57 HOT-PKG-05 actor deepen (reservation create/patch fan-out) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 CLI-57 leftovers 501/807/room, PR #198 `260e685bc`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-51/CLI-57 SCREEN (miss windows + hotel actor on quota drop + episode-only room on lifecycle) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 CLI-57 full-date miss test, PR #198 `4525c45f8`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (copy-only test alignment) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 CLI-57 assign leftovers, PR #198 `61e24a4b9`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays **SCREEN** (sticky unseated ledger + i18n body parts + lane «+»; server lifecycle/quota audit/room readers) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. No Scaffold ✅. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 CLI-57 one deadline per recalc/reseat apply, PR #198 `c4ea5ce66`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57/CLI-59 stay SCREEN (server: admin apply does not double tenant seating budget across chunks) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 CLI-57 seating deadline per call, PR #198 `ce01ac245`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (server scheduling honesty; ADR text) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 CLI-57 ADR sync + tenant seating budget, PR #198 `61c065b10` / `7501e98a1`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (docs + server: pay/walk-in/checkout/bath pin use `packageAssignSeatingBudgetMs`; ADRs match half-hour + overlay + v3 seating) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 CLI-57 CI typecheck, PR #198 `70adb1d48`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (no UI/API contract change) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 CLI-57 standalone extras course clock, PR #198 `278ac0a94`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (`ExtrasAssignModal` POST unchanged; server passes remembered `courseSearchHm` on seating bag) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 CLI-57 v3 schema + plan floor + classic course clock, PR #198 `06720e542`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (v3 commit body fields reach service; classic extras/masseur keep remembered search on later course days) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged.

**Closeout (2026-12-23 CLI-57 remember-clock + v3 UX, PR #198 `ead4f9072`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (same modals; overlay honesty; v3 stays on form) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged.

**Closeout (2026-12-23 CLI-57 brief gap pass, PR #198 `f6d9125`):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (v3 start picker, outcome/Досадить on v3+extras, settings budget, `seatingContinued` label) — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. `docs/editions/clinic.yaml` unchanged.

**Closeout (2026-12-23 CLI-57 half-hour Saxla + seating budget, Chingiz brief):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. CLI-57 stays SCREEN (overlay + countdown; **half-hour** start picker; 60s shared seating budget; «Досадить») — **do not** lift Demo/Pilot/sell. Rollup stays 🟡. Not SHOW. No Scaffold ✅. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-16 stay reconcile boot tenant):** CLI-54 stays SCREEN. AC-CLI-SAN-PAX stays 🟡. The in-process stay reconcile now runs each pool organization inside `runWithSatelliteTenant`; the boot pass no longer fails with `SatelliteOrganizationUnboundError` on SHARED. Gate / Pilot / Edition / Sell unchanged. `docs/editions/clinic.yaml` unchanged.

**Closeout (2026-12-16 CLI-57 bug 609, with bug 501 on the same branch):** CLI-57 stays SCREEN. Gate ✅ unchanged. BE stays ✅ for the assign API (day list and replaced-block cap are unit-tested, not a new product layer). UI 🟡: the existing modal lists one reason per day and can toast `day_full` on the replaced block. Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Rollup stays 🟡. Not SHOW. No Scaffold ✅. `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-16 course recalc super-admin):** CLI-60 stays SCREEN. Gate ✅ unchanged. BE stays as it was (route now 403 for a non-super-admin). UI 🟡: the button is SuperAdmin only, not an OpsUI control, and is not SHOW. Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Rollup stays 🟡 (worst layer). No Scaffold ✅ (unit negative only, no field path). `docs/editions/clinic.yaml` unchanged. `era-readiness-matrix` N/A (no API level or DELIVERY % change).

**Closeout (2026-12-22 CLI-71 paid doctor visit window):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. New OpsUI and SatAdmin screens stay SCREEN, not SHOW. Rollup stays 🟡 (worst of UI 🟡, Demo 🟡, Pilot open). `clinic.yaml` untouched (sell claim unchanged). `era-readiness-matrix` N/A.

