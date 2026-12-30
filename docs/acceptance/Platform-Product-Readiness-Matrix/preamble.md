# Platform — Product Readiness Matrix (one screen)

**Canon:** [`ERA-Acceptance-Standard.md`](../../products/ERA-Acceptance-Standard.md) §3.4  
**Purpose:** answer «readiness / can we show / sell?».  
**Not the same as** [`Platform-Implementation-Matrix.md`](../Platform-Implementation-Matrix.md) (= Scaffold BE / AC only).  
**Not** [`READINESS_MATRIX.md`](../../READINESS_MATRIX.md) (engineering API/DELIVERY %).

**Sources:** Sprint-Index · Implementation-Matrix · UAT-SMOKE · COVERAGE · Pilot · [`docs/editions/platform.yaml`](../../editions/platform.yaml)

**Legend:** ✅ · 🟡 · ❌/`[ ]` · ⏸ external · `n/a`  
**Row rollup** = worst(Gate, BE, UI, Demo/TE, Pilot lab, Pilot field) — not BE alone.  
**Closeout (2026-12-30 orchestrator PR #276 HEAD `b260bb7a8`, checklist 1–6):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. Unified internal `@ServiceAuth` (ORCH-SERVICE-AUTH-01) — HEADLESS API negatives only; no new screen; not Scaffold ✅. Rollup stays 🟡. `platform.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 orchestrator PR #271 HEAD `f803dac4e`, checklist 1–6):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. Orch boot cycle + `@Public()` on `v1/internal/workforce/fnb/*` and `v1/internal/structure/*` (sync-fnb + F&B/retail upsert) — API/CI only; no new screen, no Pilot/sell lift. Rollup stays 🟡. `platform.yaml` untouched (`pilot_ready: false`). `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.

**Closeout (2026-12-29 edge maintenance, PR #244 HEAD `19c2d90d7`):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Sell unchanged. Re-review GO; runbook-only rollback fix — no readiness lift. Rollup **🟡**. `platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-28 desktop root rem scale, NAFTA → `master`):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. Global rem density is not a new screen; UI-COVERAGE-BOARD classes unchanged (no SHOW). Rollup stays 🟡. `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A.
**Closeout (2026-12-26 PR #226 audit, PR #5 support enforce + memory):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. Tenant episodic isolation + name-heuristic hardening are HEADLESS/API — no UI/Demo lift. AC-CP-SUPPORT / AC-PLAT-AI-GUARD / AC-PLAT-AI-MEMORY stay 🟡 out of BE rollup. Rollup stays 🟡. `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-26 support enforce + memory wire, PR #5):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HEADLESS guardrails + memory wiring does not lift UI/Demo. AC rows stay 🟡 out of BE rollup. Rollup stays 🟡. `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-26 AI agent memory library, PR #4 / #223):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. PLAT-AI-MEMORY-01 is HEADLESS (no actor screen). AC-PLAT-AI-MEMORY stays 🟡 and out of the BE rollup, so BE stays 🟡 from TOPO. Rollup stays 🟡. `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-26 support guardrails shadow, PR #221):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HEADLESS guardrails contour does not lift UI/Demo. AC-CP-SUPPORT and AC-PLAT-AI-GUARD stay 🟡 out of BE rollup. Rollup stays 🟡. `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-26 support header launcher, PR #218):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. Header launcher (SCREEN) does not lift UI or Demo to ✅. Finance chat stays placeholder until a dedicated wiring PR. AC-CP-SUPPORT stays 🟡 out of BE rollup. Rollup stays 🟡. `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-26 AI guardrails library, PR #219):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. PLAT-AI-GUARD-01 is HEADLESS (no actor screen). AC-PLAT-AI-GUARD stays 🟡 and out of the BE rollup, so BE stays 🟡 from TOPO. Rollup stays 🟡. `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A. Live-probe hardening (`7cf97a532`) does not change rollup layers.

**Closeout (2026-12-21 programmatic SEO):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. Public `/{locale}/compare|integrations|use-cases` and Super Admin `/pseo` are SCREEN and do not lift UI or Demo to ✅. AC-CP-SITE stays 🟡 and out of the BE rollup, so BE stays 🟡 from TOPO. Rollup stays 🟡 (worst of Gate ✅, BE 🟡, UI 🟡, Demo 🟡, Pilot [ ]). `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-21 org membership deactivation):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. `/settings/team` deactivate, restore, and history are SCREEN and do not lift UI or Demo to ✅. Restore, invite, and access approval cannot assign `OWNER`. Buyer-portal admin JWT requires an active membership. AC-CP-TEAM-ACCESS stays 🟡 and out of the BE rollup, so BE stays 🟡 from TOPO. Rollup stays 🟡 (worst of Gate ✅, BE 🟡, UI 🟡, Demo 🟡, Pilot [ ]). `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-11 omnichannel support):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. `platform-web` `/support` and the shell launcher are SCREEN and do not lift UI or Demo to ✅. AC-CP-SUPPORT stays 🟡 and out of the BE rollup, so BE stays 🟡 from TOPO and is not darkened by this row. Rollup stays 🟡. `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 boot before import):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. Rollup stays 🟡 (worst of TOPO BE, UI, Demo, Pilot). No new screen. Loading the snapshot in the Nest process does not lift UI or Demo. `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 OTP pepper seed):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. Rollup stays 🟡 (worst of TOPO BE, UI, Demo, Pilot). No new screen. `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 managed secret store):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. Rollup stays 🟡 (worst of TOPO BE, UI, Demo, Pilot). SuperAdmin `/settings/secrets` is SCREEN (name, source, date; no value) and does not lift UI or Demo to ✅. The server-only pg reader does not add a show screen. `platform.yaml` untouched (`pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 production token isolation):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Rollup stays 🟡 (TOPO). No new screen. Production does not borrow another service token. `platform.yaml` untouched. `era-readiness-matrix` N/A.
**Closeout (2026-12-06 billing webhook secret):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Rollup stays 🟡 (TOPO). No new screen. `PAYMENT_WEBHOOK_SECRET` is wiring only. `platform.yaml` untouched. `era-readiness-matrix` N/A.
**Closeout (2026-12-06 folklore SSO filter):** Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Placeholder SSO and event token stay out of the payload; real values still sync. No new show screen. Rollup stays 🟡. `platform.yaml` untouched. `era-readiness-matrix` N/A.
**Closeout (2026-11-30 Platform org shell UI unify + second-pass):** SA `platform…/orgs/[id]/*` channels-style chrome; sat-label helper; payments Field modals; tab message auto-dismiss. CP-SA-CONSOLE / PAY-METHODS / ACCESS / CHANNELS stay API/SCREEN. Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. `platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-30 Control Home deepen):** Owner Add department on Structure; Platform apps shell (profile/structure/billing/comms/documents); grouped org switcher; Home context strip + F&B/Retail outlets hint. CP-HOME/STRUCTURE stay API/SCREEN. Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. `platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-29 first-org multi-tenant):** Register → empty workspace until Connect; SHARED Connect writes pool `SatelliteEndpoint` + honest Sync; Finance SSO provisions CP org UUID (no Nafta oldest-org); CRM/thin launch origins; hotel/clinic request-tenant. Lab path fixed; edition remains `mvp` / not Pilot. Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. CP-LAUNCH/CP-BIND stay API. `platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 Sync code on dev):** `writeFrom` and the finance `placementFreeze` allow-list are in `dev` `f51cf7c`. The running images are still the previous ones until that SHA is deployed. CP-CFG-01 stays API. Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Rollup stays 🟡. `platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-25 clinic Sync headers):** CP-CFG-01 stays API. AC-CP-CFG stays Scaffold ✅. Clinic image `dev-c32960d` accepts the Sync POST. Finance image still 400 on `placementFreeze`. Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup stays 🟡. `platform.yaml` untouched. `era-readiness-matrix` N/A. Not SHIPPED. Not a SHARED pool.

**Closeout (2026-11-25 Nafta cadre rules ops seed):** staging IR + kadrlar-suallar → position regime/hours, dual-stavka siblings, unit managers (SPA→Baş həkim), shift types/cycles. CP-WF-ORG/JOB/POS stay **API**; AC-CP-WF-JOB 🟡. Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell **unchanged**. `platform.yaml` untouched. `era-readiness-matrix` N/A (no DELIVERY % / consumer API level).

**Closeout (2026-11-18 construction staff fan-out):** CP-WF-HIRE hire/Login & access includes `industry_construction`; fan-out `CONSTRUCTION_API_URL` → CN-STAFF-01. Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-11):** guest app frame. AC-CP-GUEST-APP 🟡 out of BE rollup. CP-GUEST-APP-01 API/SCREEN. Gate ✅ / BE 🟡 / UI 🟡 / Demo ❌ / Pilot [ ] / Edition `mvp` / Sell unchanged. `platform.yaml` untouched. `READINESS_MATRIX` N/A. The line rollup stays the existing worst layer.

**Closeout (2026-11-11 catalog):** AC-CP-GUEST-APP-CATALOG 🟡 out of BE rollup. CP-GUEST-APP-02 API/SCREEN. Gate/Sell/`platform.yaml` unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-11-11 guest app preview):** AC-CP-GUEST-APP-PREVIEW 🟡. CP-GUEST-APP-03 SCREEN. Gate ✅ / BE 🟡 / UI 🟡 / Demo ❌ / Pilot [ ] / Edition `mvp` / Sell unchanged. `platform.yaml` untouched.

**Closeout (2026-11-11 guest phone product polish):** Hotel `apps/guest-app` shell deepen only. CP-GUEST-APP-01…03 stay API/SCREEN; AC-CP-GUEST-APP* stay 🟡. Gate/BE/UI/Demo/Pilot/Edition/Sell/`platform.yaml` unchanged.

**Closeout (2026-11-12 guest phone chrome + exchange):** Hotel shell overlay escape; CP-GUEST-APP-01…03 stay API/SCREEN; AC-CP-GUEST-APP* stay 🟡. Gate/BE/UI/Demo/Pilot/Edition/Sell/`platform.yaml` unchanged.

**Closeout (2026-11-11 catalog):** AC-CP-GUEST-APP-CATALOG 🟡. CP-GUEST-APP-02 API. Gate/BE/UI/Demo/Pilot/Edition/Sell unchanged. `platform.yaml` untouched.

**Closeout (2026-11-10 d):** org access keys tab. AC-CP-ACCESS 🟡 out of BE rollup. ORCH-ACCESS-01 API/SCREEN. Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `platform.yaml` untouched. `READINESS_MATRIX` N/A.

**Closeout (2026-11-10 c):** CP-DOC-01 cycle 4 reply-to, file text, template step edit, ALL waiting list, return-to-step. AC-CP-DOC stays 🟡 out of BE rollup. Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `platform.yaml` untouched. `READINESS_MATRIX` N/A.

**Closeout (2026-11-09):** CP-DOC-01 document register API+SCREEN. AC-CP-DOC 🟡 out of BE rollup. Gate ✅ / BE 🟡 / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `platform.yaml` untouched. `READINESS_MATRIX` N/A.

**Closeout (2026-10-31):** night-audit correlation ids enqueue. FIN-02 stays HEADLESS. Gate / BE / UI / Demo / Pilot / Sell unchanged. Edition stays `mvp`.

---
