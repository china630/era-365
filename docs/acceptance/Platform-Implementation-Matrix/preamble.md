# Platform — Implementation Matrix (AC / Scaffold BE)

**Canon:** [`ERA-Acceptance-Standard.md`](../../products/ERA-Acceptance-Standard.md) §3.2  
**Not readiness:** for sell/show/UI use [`Platform-Product-Readiness-Matrix.md`](../Platform-Product-Readiness-Matrix.md)  
**Coverage facts:** [`COVERAGE_MATRIX.md`](../../COVERAGE_MATRIX.md)

**Closeout (2026-12-29 edge maintenance, PR #244 HEAD `1ebc4f88b`):** AC-CP-MAINT stays Scaffold **🟡** and **out of BE rollup**. CP-MAINT-01: overlay SSOT `traefik/dynamic/dynamic.yml`; contract tests for bypass parentheses + service map; forwardAuth forged bypass → 503; prod-only `MAINTENANCE_BYPASS_SECRET`; bypass cookie `Domain`; node overlay CLI. Still no PRD AC sentence and no droplet Traefik e2e signoff — not Scaffold ✅. AC-CP-SA unchanged ✅. Pilot [ ] unchanged. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-28 desktop root rem scale, NAFTA → `master`):** Platform kit `era-desktop-root-scale.css` (`html { font-size: 12.8px }` from lg); ops shells `body { font-size: 1rem }`; `text-[Npx]` banned (`lint:no-text-px`). Merged with `master` marketing/terms/calc, support header launcher, retail promotion password, hotel slice coalesce — **master behaviour kept**, density → 12.8px/rem. No new PRD AC sentence and no negative path → **not Scaffold ✅**. CP-UI-SHELL-02 **API** in COVERAGE. Gate `qa:shell` `12.8/16` + `support` slot; edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-26 PR #226 audit on support enforce + memory, PR #5):** AC-CP-SUPPORT, AC-PLAT-AI-GUARD, and AC-PLAT-AI-MEMORY stay Scaffold **🟡** and **out of BE rollup**. Per-org episodic on tracker close uses linked reporter bodies only (`support-memory-episode.spec.ts` cross-tenant negative); embedder dim **384**; `presidio_names` unified Unicode + role-prefix skip + product allowlist. Jest guardrails **137** / memory **19** / support **38**. Platform-web escalation cards deferred. No PRD AC sentence and no field UAT — not Scaffold ✅. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-26 support enforce + memory wire, PR #5):** AC-CP-SUPPORT, AC-PLAT-AI-GUARD, and AC-PLAT-AI-MEMORY stay Scaffold **🟡** and **out of BE rollup**. Support runs `enforce` when `AI_GUARDRAILS_MODE=enforce` (default `shadow`); `@era/ai-agent-memory` read/write with tenant isolation; `presidio_names` in guardrails jest **136** / memory jest **19** / support jest **36**. Platform-web escalation inbox cards remain deferred. No PRD AC sentence and no field UAT — not Scaffold ✅. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-26 AI agent memory library, PR #4 / #223):** AC-PLAT-AI-MEMORY stays Scaffold **🟡** and **out of BE rollup** (HEADLESS `packages/ai-agent-memory`; 18 jest incl. full-field PII scrub, surface isolation, pgvector extension+column probe, episodic `outcomeFilter` SQL). Orchestrator migration + Dockerfile only; support/CRM `retrieve` wiring open. No PRD AC sentence and no field UAT — not Scaffold ✅. Does not reopen AC-CP-SUPPORT. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-26 support guardrails shadow, PR #221 / ADR PR #3):** AC-CP-SUPPORT and AC-PLAT-AI-GUARD stay Scaffold **🟡** and **out of BE rollup**. Orchestrator support runs five `@era/ai-guardrails` layers in default `shadow` (`system_config`); negatives in `support-guardrails.spec.ts` / `support-guardrails-failopen.spec.ts` (safeParse fallback, RBAC clean Layer 4, enforce hold, newline storage). No PRD AC sentence and no field UAT — not Scaffold ✅. WhatsApp/Telegram send stays mock; `enforce` is config-only until PR #5 review. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-26 support header launcher, PR #218):** AC-CP-SUPPORT stays Scaffold **🟡** and **out of BE rollup**. Kit contract asserts header mount (not floating shell control). Finance shows the unconfigured placeholder only; no implicit env API base in the widget. `platform-web` still passes explicit `apiBase`/`accessToken`. No PRD AC sentence and no field UAT — not Scaffold ✅. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-26 AI guardrails library, PR #219):** AC-PLAT-AI-GUARD stays **🟡** and **out of BE rollup** (HEADLESS package; 131 jest incl. live-probe promise/recipient/passport). Not Scaffold ✅. Does not reopen AC-CP-SUPPORT. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 Omnitech org fiscal policy):** AC-CP-PAY-METHODS stays Scaffold **🟡** (no PRD AC sentence for deposit prepay vs ordinary sale or mixed-tender mode). Orch `GET/PATCH …/fiscal-settings` + Payments UI Omnitech policy card; Sync `fiscalSettings` on runtime-config. Satellites consume via kit; live KKM field-intent — not Scaffold ✅. Pilot [ ] unchanged. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 Omnitech 6.20 + queue IN_FLIGHT):** `@era/fiscal` Omnitech driver API **6.20** prepay application on `sale`; queue `IN_FLIGHT` + `tryAcquireForSend` so background drain cannot double-send. No new platform Scaffold ✅. Proof: kit `omnitech.test.ts` / `fiscal-queue.test.ts`. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 Omnitech incomingSum + stale IN_FLIGHT):** API 6.20 `incomingSum` is cash received (`cashSum`); drain reclaims stale `IN_FLIGHT` after history check (`ERA_FISCAL_QUEUE_IN_FLIGHT_STALE_MS`). No new Scaffold ✅. Proof: kit tests. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-21 programmatic SEO):** AC-CP-SITE stays Scaffold **🟡** and **out of BE rollup**. CP-SITE-03 adds `site_pseo_pages`, public PUBLISHED reads, Super Admin `/pseo`, and wave-1 ~276 pages. Negatives: `site-pseo.service.spec.ts` hides DRAFT/ARCHIVED as 404; `admin-site-pseo.controller.spec.ts` requires JWT + SuperAdmin + platform permission. No PRD AC sentence and no field UAT, so not Scaffold ✅. Stage 1 catalog 13×20, locale llms, and localized 404 stay on CP-SITE-01. Pilot [ ] unchanged. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-21 org membership deactivation):** AC-CP-TEAM-ACCESS is Scaffold **🟡** and **out of BE rollup**. Team soft-deactivates and restores org access; workforce terminate uses the same membership path. Restore, invite, and access approval reject `OWNER` and roles cloned from `OWNER`. Buyer-portal admin JWT requires an active membership. Negatives live in `membership-access.service.spec.ts`, `organization.controller.spec.ts`, `organization-owner-assign.spec.ts`, `buyer-portal.controller.spec.ts`, `workforce-provision.terminate.spec.ts`, and `cp-auth-negative.spec.ts`. No PRD AC sentence and no field UAT, so not Scaffold ✅. AC-CP-WF stays ✅ and is not reopened. Pilot [ ] unchanged. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-11 omnichannel support):** AC-CP-SUPPORT is Scaffold **🟡** and **out of BE rollup**. Unit negatives exist (`support-classify.spec.ts` hides another organization; `support-webhook.spec.ts` rejects a bad signature and keeps outbound mock until live; `support-redact.spec.ts` strips secrets before the model call; kit `support-chat-widget.contract.test.ts` keeps the header free of the widget). No PRD AC sentence and no field UAT, so not Scaffold ✅. WhatsApp and Telegram delivery stay mock. AC-CP-SA stays ✅ and is not reopened. Pilot [ ] unchanged. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 boot before import):** AC-CP-SECRETS stays Scaffold **🟡** and **out of BE rollup**. `getSecret` and `cachedSecret` run inside the function that uses the value. A module-level call throws `… is required in production` before the snapshot exists, so the gate `scripts/check-managed-secret-reads.mjs` rejects it. Every Nest entrypoint awaits `bootManagedSecrets` before `NestFactory.create`. Next and Nest do not share the snapshot. No PRD AC sentence and no HTTP 403, so not Scaffold ✅. AC-CP-CFG stays Scaffold ✅ and is not reopened. Pilot [ ] unchanged. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 OTP pepper seed):** AC-CP-SECRETS stays Scaffold **🟡** and **out of BE rollup**. Seed generates `BANK_DBO_OTP_PEPPER` when the bank-core container value is empty and never generates `PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, or `AUDIT_HASH_SECRET`. `ERA_GUEST_QR_SECRET` stays derived from `ERA_GUEST_IDENTITY_SECRET` before generate. No PRD sentence and no HTTP 403, so not Scaffold ✅. AC-CP-CFG stays Scaffold ✅ and is not reopened. Pilot [ ] unchanged. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 managed secret store):** AC-CP-SECRETS is Scaffold **🟡** and **out of BE rollup**. Production reads the nine names only from `era_managed_secrets` and names the key when the row is missing; env is ignored there. Dev/test/CI still use env then ConfigService. Kit negatives: production ignores a set env value; keyring names refuse manual rotate. No PRD AC sentence and no HTTP 403 suite, and the cutover is field-intent, so not Scaffold ✅. The pg reader is `@era/satellite-kit/secrets/store` only (not on the client barrel). Phase 2 adds twelve names (JWT, service tokens, bridge secrets, guest QR, hotel secret box) with the same production rule. `HOTEL_SECRET_BOX_KEY` is not rotated here. That does not add a PRD sentence or an HTTP 403, so the color stays 🟡. AC-CP-CFG stays Scaffold ✅ on `cp-cfg-negative.spec.ts` and is not reopened. Pilot [ ] unchanged. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A (no API level or DELIVERY %).

**Closeout (2026-12-10 production token isolation):** AC-CP-CFG stays Scaffold ✅. In production the process reads only its own key (`SATELLITE_EVENT_SERVICE_TOKEN`, `MDM_INTERNAL_SERVICE_TOKEN`, `CONTROL_PLANE_SERVICE_TOKEN`, `ERA_GUEST_QR_SECRET`) and throws naming the missing key. Dev/test may still alias. Existing negative `cp-cfg-negative.spec.ts` still covers a missing Bearer and a folklore omit. **No new Scaffold ✅.** Pilot [ ] unchanged. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-06 folklore SSO filter):** AC-CP-CFG stays Scaffold ✅. `isComposeFolkloreSecret` treats `CHANGE_ME` with `_` or `-` in any case as folklore, so those values stay out of Sync and desired-state. A non-placeholder SSO and event token still copy through. Negative: `cp-cfg-negative.spec.ts` (omit + include). **No new Scaffold ✅.** Pilot [ ] unchanged. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-30 Platform org shell UI unify + second-pass):** SuperAdmin `platform-web` org tabs shared chrome (`OrgTabFrame` / section / list-row); sat-label parity channels↔connections; payments ModalShell `Field`. AC-CP-PAY-METHODS / AC-CP-ACCESS / AC-CP-CHANNELS residuals **unchanged** 🟡 (UI polish only; no new negatives → not Scaffold ✅). Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-30 Control Home deepen):** Owner `POST /v1/structure/departments` + structure negatives; AC-CP-HOME residual deepen only (not Scaffold ✅). Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-29 first-org multi-tenant):** AC-CP-AUTH / AC-CP-BIND / AC-CP-CFG stay Scaffold ✅ (existing negatives). Deepen only: SHARED Connect → pool `SatelliteEndpoint` + honest `synced`; launch-url `system_config`; empty workspace until Connect; Finance `cp-provision` claims-org (unit tests). **No new Scaffold ✅.** Pilot [ ] unchanged. Gate/edition/`platform.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 Sync code on dev):** AC-CP-CFG stays Scaffold ✅. Kit `writeFrom` and the finance DTO are in `f51cf7c`. Not a new Scaffold ✅. The droplet still runs the previous images. Gate/edition unchanged. `platform.yaml` untouched.

**Closeout (2026-11-25 clinic Sync headers):** AC-CP-CFG stays Scaffold ✅ (existing negatives). Clinic Nest on `dev-c32960d` reads the Sync POST without a missing kit export. Finance droplet still 400 on `placementFreeze`. Not a new Scaffold ✅. Not Pilot. Gate/edition unchanged. `platform.yaml` untouched. `READINESS_MATRIX` N/A.

**Closeout (2026-11-11 guest app frame):** AC-CP-GUEST-APP 🟡 out of BE rollup. CP-GUEST-APP-01 API/SCREEN. Brand is not letterhead. Phone shell is `apps/guest-app` (empty rows, no guest journey). Gate/Pilot/edition unchanged. `platform.yaml` untouched. `READINESS_MATRIX` N/A. Not Scaffold ✅. Not SHIPPED.

**Closeout (2026-11-11 guest app catalog):** AC-CP-GUEST-APP-CATALOG 🟡 out of BE rollup. CP-GUEST-APP-02 API/SCREEN. Owner catalog/offers/lead-alert. Gate/Pilot/edition unchanged. `platform.yaml` untouched. Not Scaffold ✅.

**Closeout (2026-11-11 guest app preview):** AC-CP-GUEST-APP-PREVIEW 🟡 out of BE rollup. CP-GUEST-APP-03 SCREEN. Live form-state phone chrome. Gate/Pilot/edition/`platform.yaml` untouched. Not Scaffold ✅. Not SHIPPED.

**Closeout (2026-11-11 guest phone product polish):** Hotel phone UI deepen; CP-GUEST-APP-01…03 / AC-CP-GUEST-APP* unchanged 🟡. Gate/Pilot/edition/`platform.yaml` untouched. Not Scaffold ✅. Not SHIPPED.

**Closeout (2026-11-12 guest phone chrome + exchange):** Hotel phone overlay escape + Nest exchange import; CP-GUEST-APP-01 shell note only. AC-CP-GUEST-APP* stay 🟡. Gate/Pilot/edition/`platform.yaml` untouched. Not Scaffold ✅. Not SHIPPED.

**Legend:** Scaffold ✅ / 🟡 / `[ ]` · Pilot-ready `[x]` / `[ ]` / ⏸  
**Scaffold ✅** only with PRD wording + negative path + no Critical residual + not field-intent.

**BE deepen (2026-08-17):** Green Scaffold BE Wave 7 — `era-orchestrator/apps/api/src/**/cp-*-negative.spec.ts` (AUTH/BILL/MDM/WF/SA/INT/BIND/CFG).  
**Night-audit enqueue (2026-10-31):** BullMQ job id replaces `:`, including clinic and staff fan-out. Not a new AC row and not Scaffold ✅. FIN-02 stays HEADLESS. Does not change the BE rollup.  
**Wave 8 (2026-08-18):** TOPO briefly excluded; **reverted same day** — owner: TOPO stays **in** BE rollup as 🟡. Playbook: [BE-OPEN-AND-TOPO-RETURN.md](../BE-OPEN-AND-TOPO-RETURN.md).

---
