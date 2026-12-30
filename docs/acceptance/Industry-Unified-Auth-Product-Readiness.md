# Industry satellites — unified staff auth (Product Readiness)

**SSOT for sell/show:** each line’s `*-Product-Readiness-Matrix.md` — this page is a **rollup summary** only.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #272 round 3 `1982ff2ca3`):** (1) COVERAGE **r3** on shared/finance/retail/fnb UNIFIED + PLATFORM actors. (2) IM AC-* **🟡**. (3) Gate ✅ · BE ✅ · UI/Demo 🟡 · Pilot `[ ]` rollups **unchanged** (worst **🟡**). (4) Sprint-Index preamble; **no** `*.yaml` sell/gate change. (5) `check:acceptance` + `:strict` PASS. (6) `era-readiness-matrix` N/A.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #272 round 2 `1a52e5036`):** Steps 1–5; Gate/BE/UI/Demo/Pilot rollups **unchanged** (worst **🟡**); all `*.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #272 round 1 `783b2b79b`):** Steps 1–5; Gate/BE/UI/Demo/Pilot rollups **unchanged** (worst **🟡**); all `*.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR8 construction [#265](https://github.com/china630/era-365/pull/265) r1 acceptance):** COVERAGE `construction.md` UNIFIED-AUTH-01 actors; Construction PRM rollup **🟡** unchanged (Gate ✅ · BE ✅ · UI/Demo 🟡 · Pilot `[ ]`); Industry IM AC-CON-AUTH-UNIFIED **🟡**. `construction.yaml` **unchanged**. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #243 round 6 `2262414b7`):** Steps 1–5; Gate/BE/UI/Demo/Pilot rollups **unchanged** (worst **🟡**); `*.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #243 round 5 `657d55707`):** Steps 1–5; Gate/BE/UI/Demo/Pilot rollups **unchanged** (worst **🟡**); all `*.yaml` untouched; Finance logout replay still open. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #243 round 4 `d072462b9` Acceptance checklist 1–6):** Steps 1–5 per ERA Standard on HEAD `d072462b9`; Gate/BE/UI/Demo/Pilot rollups **unchanged** (worst **🟡**); `hotel.yaml` / `crm.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #243 round 4 + #261 CRM tenant):** Merge #260 hotel SHARED + #243 canonical login/refresh; merge #261 CRM `runInSatelliteTenant` + #243 `staffLoginFailureJsonBody` / SSO orch resolve. PRM rollups **unchanged** (**🟡**); `hotel.yaml` / `crm.yaml` untouched; `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #243 round 4 merge #260):** Hotel SHARED tenant (#260) + canonical id/login body (#243); PRM rollups **unchanged** (**🟡**); `hotel.yaml` untouched; `check:acceptance` + `:strict` PASS.

**Closeout (2026-12-30 PR7 CRM @`05d91bd04` / [#261](https://github.com/china630/era-365/pull/261)):** CRM rollup **🟡** unchanged; build/worker proofs only. `crm.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR7 CRM review @`752cce28a` / [#261](https://github.com/china630/era-365/pull/261)):** CRM line rollup **🟡** unchanged (Gate ✅ · BE ✅ · UI/Demo 🟡 · Pilot `[ ]`); AC-CRM-AUTH-UNIFIED proof deepen only. `crm.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #254 merge `6caf248a9` + #255):** COVERAGE fnb UNIFIED-AUTH + FNB-WEB-PR1 actors (merged row); Fnb PRM rollup **🟡** unchanged (Gate ✅ · BE ✅ · UI/Demo 🟡 · Pilot `[ ]`); **no** Edition/Sell change. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #254 merge `43e0efa8e` + #253):** COVERAGE clinic UNIFIED-AUTH-01 combined actors; clinic PRM rollup **🟡** unchanged (Gate ✅ · BE ✅ · UI/Demo 🟡 · Pilot `[ ]`); **no** Edition/Sell change. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #260 `b28386176` hotel SHARED tenant R3):** (1) COVERAGE `hotel.md` UNIFIED-AUTH-01 API actors — Elektraweb login `runInSatelliteTenant`, guest-request **no** org header, integration **15**; (2) Industry IM AC-HOT-AUTH-UNIFIED **🟡** (not Scaffold ✅ — no field multi-org UAT); (3) PRM Hotel line **unchanged** (Gate ✅ · BE ✅ · UI/Demo 🟡 · Pilot `[ ]` · rollup **🟡**); (4) `Hotel-Sprint-Index` + `docs/editions/hotel.yaml` **unchanged** (gate/sell); (5) `check:acceptance` + `:strict` PASS (41 legacy WARN); (6) `era-readiness-matrix` N/A. OTA **open**: [nest-public-routes.md](../module-maps/hotel-pms/nest-public-routes.md).

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #260 `156ab6a9a` hotel SHARED tenant R2):** (1) COVERAGE `hotel.md` UNIFIED-AUTH-01 API actors (`runInSatelliteTenant` callbacks, integration **13**); (2) Industry IM AC-HOT-AUTH-UNIFIED **🟡** (not Scaffold ✅ — no field multi-org UAT); (3) PRM Hotel line **unchanged** (Gate ✅ · BE ✅ · UI/Demo 🟡 · Pilot `[ ]` · rollup **🟡**); (4) `Hotel-Sprint-Index` preamble — `hotel.yaml` **unchanged**; (5) `check:acceptance` + `:strict` PASS; (6) `era-readiness-matrix` N/A. OTA **open**: [nest-public-routes.md](../module-maps/hotel-pms/nest-public-routes.md).

**Closeout checklist (2026-12-30 ERA Acceptance Standard — PR #260 `525dd1674` hotel SHARED tenant PR5):** (1) COVERAGE `hotel.md` UNIFIED-AUTH-01 API actors; (2) Industry IM AC-HOT-AUTH-UNIFIED **🟡** (explicit Nest tenant + Postgres integration — not Scaffold ✅); (3) PRM Hotel line **unchanged** (Gate ✅ · BE ✅ · UI/Demo ✅ · Pilot open · rollup worst layer unchanged); (4) `Hotel-Sprint-Index` preamble note — `hotel.yaml` unchanged; (5) `check:acceptance` + `:strict` PASS; hotel `test:integration` **4**; (6) `era-readiness-matrix` N/A. Generic OTA webhook **open** on SHARED: [nest-public-routes.md](../module-maps/hotel-pms/nest-public-routes.md).

**Closeout (2026-12-30 PR #254 `c40ba65c4` acceptance):** COVERAGE shared/platform/hotel/clinic backfill ops notes (`verify-complete`, kit `pg`); merge master + fnb ADR actors; IM **🟡** — **no** Gate/Demo/Pilot/Edition/Sell change (rollup **🟡**). `*.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #254 `c67044184` NO-GO + acceptance):** COVERAGE/platform/shared/hotel/clinic/fnb actor rows (pre-deploy `docker cp` backfill + managed secrets; PR #233 transfer evidence on hotel UNIFIED-AUTH); IM AC-*-AUTH-UNIFIED **🟡**; **no** Gate/Demo/Pilot/Edition/Sell change (rollup **🟡**). `*.yaml` untouched. `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #252 `cee883b44` acceptance):** COVERAGE `fnb.md` UNIFIED-AUTH-01 API/route-inventory actors; IM **🟡** — BE/UI/Demo/Pilot rollups **unchanged** (worst **🟡**); **no** Gate/Edition/Sell change. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #252 shared Nest tenant CI guard):** COVERAGE `fnb.md` UNIFIED-AUTH-01 API/guard actors (`check:nest-request-tenant` enforce F&B); IM **🟡** — **no** Gate/Demo/Pilot/Edition/Sell change (repo CI tooling only). `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR #243 resume + master merge):** Merged `master` (#246/#250); transitional OR-match; migrate CI; hotel internal subscription snapshot — **no** Gate / BE / UI / Demo / Pilot / Edition / Sell change (worst **🟡**). `era-readiness-matrix` N/A.

**Closeout (2026-12-29 PR #250 `943d1b027` F&B reference tenant):** COVERAGE `UNIFIED-AUTH-01` / FNB-AUD-01 / FNB-CARD-01; IM AC-FNB **🟡** — **no** Gate/Demo/Pilot/Edition/Sell change. `fnb.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-29 PR #243 r4):** COVERAGE actor/API notes — Prisma-accurate industry migrate SQL + CI Postgres apply tests; finance prod PK dated in README; **no** Gate / BE / UI / Demo / Pilot / Edition / Sell change (worst **🟡**). Field prod SQL + dry-run still open. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-29 PR #243 review):** COVERAGE/API honesty: create PK = orch UUID; **transition** session OR-match until prod SQL per satellite; legacy reprovision not locked out. IM AC-* **🟡** — **no** Gate / BE / UI / Demo / Pilot / Edition / Sell change (worst **🟡**). `*.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-29 PR #243 r3):** Finance PK SQL removed from PR (audit HMAC chain); README industry-only playbook + finance separate procedure; COVERAGE finance/orch/shared; **no** Gate / BE / UI / Demo / Pilot / Edition / Sell change (worst **🟡**). `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-29 PR #243 review round 2):** COVERAGE actor notes for industry prod PK SQL + CRM/auto session/reprovision fixes; **no** Gate / BE / UI / Demo / Pilot / Edition / Sell change (worst **🟡**). Prod migration not applied in field. `check:acceptance` + `:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-29 PR #243 staff PK alignment, superseded on session path by review):** initial closeout noted PK-only session — **not** deploy-safe for unmigrated satellites; corrected in review commit on same PR.

**Closeout (2026-12-28 PR #233 merge `master` `bdc5a1d9d`):** COVERAGE/Sprint doc merge with #234–#236 — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **🟡**). `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #233 `f66664c2c` idempotent redeploy):** Orch migrate skips already-imported staff; label after row complete; cross-satellite preflight all pending aliases — **no** Gate/Demo/Pilot/Edition/Sell change (BE/UI/Demo/Pilot rollups **🟡**). `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #233 deploy cutover):** COVERAGE orch/shared actor notes for bundled migrate + deploy entry; IM **🟡** — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **🟡**). Negatives in jest (`staff-migrate-*`); prod droplet image smoke not in-repo proof. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 HEAD `b9ffc4701` Acceptance checklist):** Orch gate → shared kit `staff-credential-class` (no auth-rule drift); COVERAGE orch/shared notes; IM **🟡** — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **🟡**). `check:acceptance:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 HEAD `13ed0d1b6` Acceptance checklist):** Re-ran steps 1–6; COVERAGE actor rows + IM **🟡** current since `d0a621012`; CI-only commits — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **🟡**). `check:acceptance:strict` PASS (41 legacy WARN). `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 `df8c917df`):** `STAFF_PROVISIONED` manager promotion gated at workforce fan-out + six `staff-provision.ts` satellites; clinic credential **`code`** — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **🟡**). `check:acceptance:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 `f2c7c3eec` Acceptance Standard):** COVERAGE bank/retail/clinic/finance + industry UNIFIED-AUTH actor rows; kit **400** + UI policy; bank SatAdmin gated — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **🟡**). `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 `d367b695b`):** COVERAGE retail/construction/logistics/wholesale/auto-service/crm/fnb + shared PLATFORM-AUTH; SatAdmin promotion UI on access/settings — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **🟡**). `check:acceptance:strict` in closeout commit. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 review `81e66f4ad`):** COVERAGE clinic/crm/hotel/finance/orch/shared; orchestrator promotion password gate; Finance recent logins; ADR — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **🟡**). `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 review-2 `470c68059`):** COVERAGE hotel/finance/orch/shared; manager `staff_credential_class`; Finance orgNo — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **🟡**). `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 review `014a75d74`):** COVERAGE/IM synced for isolated-DB review fixes — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **🟡** unchanged). `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 brief `8fda8116e`):** COVERAGE actor/API rows for eleven industry lines + platform SoR; IM negatives updated; **no** Gate/Demo/Pilot/Edition/Sell change — rollups **unchanged** (worst **🟡**). `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-27 PR #231 `fc97fe3a3`):** COVERAGE/IM synced for review blockers — **no** Gate/Demo/Pilot/Edition change (rollups **🟡** unchanged).

**Closeout (2026-12-27 PR #231 pass 3 `98e37cac9`):** COVERAGE/IM synced for migration SQL, cookie/logout, multi-satellite CP password sync — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **unchanged**, worst **🟡**).

**Closeout (2026-12-27 PR #231 Acceptance pass 2 `515efc4c5`):** COVERAGE/IM synced for dual-hash registry, migration SQL, credential sync, lab cookie mirror, i18n — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **unchanged**, worst **🟡**).

**Closeout (2026-12-27 PR #231 Acceptance checklist + CI `183544801`):** COVERAGE/IM synced; orch `nest build` fix only — **no** Gate/Demo/Pilot/Edition/Sell change (rollups **unchanged**, worst **🟡**).

**Closeout (2026-12-27 PR #231 review `eab35ad32`):** Blocker pass — Finance BFF login, migration safety, workforce credential sync, clinic browser vs standalone token, lab legacy cookie on refresh. **No** Gate/Demo/Pilot/Edition/Sell change — rollups **unchanged** (**🟡**).

**Closeout (2026-12-27 PR #231):** Restores **login/phone/PIN** + standalone **token** (nurse/lab) on top of unified SoR; `StaffLoginForm` `loginId`; COVERAGE `UNIFIED-AUTH-01` / PLATFORM-AUTH-UNIFIED API notes only. **No** Gate/Demo/Pilot/Edition/Sell change — rollups **unchanged** (worst **🟡**). IM: [Industry-Unified-Auth-Implementation-Matrix.md](./Industry-Unified-Auth-Implementation-Matrix.md).

**Closeout (2026-12-26 unified-auth PR5 / PR #230):** Header support launcher uses httpOnly BFF on industry satellites (`UNIFIED-AUTH-01` API deepen only). **No** Gate/Demo/Pilot/Edition/Sell rollup change — worst layer stays **🟡**. Implementation: [Industry-Unified-Auth-Implementation-Matrix.md](./Industry-Unified-Auth-Implementation-Matrix.md) (AC-*-AUTH-UNIFIED **🟡**).

**Closeout (2026-12-26 PR #227 audit + re-audit `efb227011`):** Staff login surfaces (`/login`, `/sso/callback`) already **SCREEN** on industry satellites; unified httpOnly sessions deepen **API** honesty (COVERAGE `UNIFIED-AUTH-01` = **API**; re-audit: `/api/auth/me` OR lookup, RSC cookie via instrumentation, kit `cookie-header`). **No** line flips Gate, Demo, Pilot, Edition, or Sell claim. Per-line UI rollup stays **🟡** (SCREEN until UAT-SMOKE multi-org). Implementation: [Industry-Unified-Auth-Implementation-Matrix.md](./Industry-Unified-Auth-Implementation-Matrix.md) (all AC-*-AUTH-UNIFIED **🟡**, out of BE rollup).

| Line | Gate | BE | UI (staff login) | Demo | Pilot | Edition / Sell |
|------|------|----|------------------|------|-------|----------------|
| Clinic | unchanged | unchanged | 🟡 SCREEN; AC-CLI-AUTH-UNIFIED 🟡 | unchanged | unchanged | `clinic.yaml` untouched |
| Hotel | unchanged | unchanged | 🟡 SCREEN; AC-HOT-AUTH-UNIFIED 🟡 | unchanged | unchanged | `hotel.yaml` untouched |
| F&B | unchanged | unchanged | 🟡 SCREEN; AC-FNB-AUTH-UNIFIED 🟡 | unchanged | unchanged | `fnb.yaml` untouched |
| Retail | unchanged | unchanged | 🟡 SCREEN; AC-RTL-AUTH-UNIFIED 🟡 | unchanged | unchanged | `retail.yaml` untouched |
| Logistics | unchanged | unchanged | 🟡 SCREEN; AC-LOG-AUTH-UNIFIED 🟡 | unchanged | unchanged | `logistics.yaml` untouched |
| Construction | unchanged | unchanged | 🟡 SCREEN; AC-CON-AUTH-UNIFIED 🟡 | unchanged | unchanged | `construction.yaml` untouched |
| CRM | unchanged | unchanged | 🟡 SCREEN; AC-CRM-AUTH-UNIFIED 🟡 (@`05d91bd04` build + Postgres **7**) | unchanged | unchanged | `crm.yaml` untouched |
| Auto service | unchanged | unchanged | 🟡 SCREEN; AC-AUTO-AUTH-UNIFIED 🟡 | unchanged | unchanged | `auto-service.yaml` untouched |
| Wholesale | unchanged | unchanged | 🟡 SCREEN; AC-WHL-AUTH-UNIFIED 🟡 (PR **#268** PR11 integration; refresh `sub` open kit **#243**) | unchanged | unchanged | `wholesale.yaml` untouched |
| Bank ops | unchanged | unchanged | 🟡 SCREEN; AC-BANK-AUTH-UNIFIED 🟡 | unchanged | unchanged | Bank module sell via Bank PRM; DBO separate |

`era-readiness-matrix` **N/A** (product acceptance track, not DELIVERY %).