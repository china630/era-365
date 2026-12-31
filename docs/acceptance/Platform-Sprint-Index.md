# Platform — Sprint / Wave Index

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)  
**Readiness:** [`Platform-Product-Readiness-Matrix.md`](./Platform-Product-Readiness-Matrix.md)  
**AC Matrix:** [`Platform-Implementation-Matrix.md`](./Platform-Implementation-Matrix.md)

Header honesty = **Product Readiness** rollup (not «all ✅»).  
Current rollup: Gate ✅ (scaffold only) · BE 🟡 (TOPO **in** rollup — code residual ≠ field hop / Scaffold ✅) · UI 🟡 · Sell: do not claim GA or SHARED pool  
2026-12-31: PR #287 `ca83cface` — fiscal queue/cron orch pool + per-org ALS (CP-TENANT-01 deepen); AC-CP-TOPO / sell / `platform.yaml` untouched; `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.
2026-12-30: PR #243 merged `5f2cd88d0` — unified industry `User.id` ↔ orchestrator UUID; Acceptance checklist 1–6 on Industry IM/PRM/COVERAGE; AC-* **🟡**; gate/sell/`*.yaml` untouched. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.
2026-12-30: orchestrator PR #276 HEAD `b260bb7a8` — unified `@ServiceAuth` internal S2S (ORCH-SERVICE-AUTH-01); discovery + licensing + quota preflight; **no Scaffold ✅**; **🟡** rollup unchanged; gate/sell/`platform.yaml` untouched; `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.
2026-12-30: orchestrator PR #271 HEAD `f803dac4e` — boot cycle + internal structure/FNB service-token HTTP guards; merge `master` #257; checklist 1–6; **🟡** rollup; gate/sell/`platform.yaml` untouched; `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A.
2026-12-30: PR #243 round 7 `2a7947a4c` — merge master through #275/#271 after tenant wave; docs union only; AC-* **🟡**; gate/sell/`*.yaml` untouched.
2026-12-30: PR #243 round 6 `2262414b7` — CI `test:bff-logout`; F&B+retail legacy-CUID IT; clinic refresh #263; Acceptance checklist 1–6; AC-* **🟡**; gate/sell/`*.yaml` untouched. `era-readiness-matrix` N/A.
2026-12-30: PR #243 round 5 `657d55707` — merge master #263/#264/#266 + CUID-safe lookup + kit BFF logout refresh revoke; Acceptance checklist 1–6; AC-* **🟡**; gate/sell/`*.yaml` untouched. `era-readiness-matrix` N/A.
2026-12-30: PR #243 round 4 `d072462b9` — merge #260 hotel + #261 CRM; Acceptance checklist 1–6; AC-* **🟡**; gate/sell/`*.yaml` untouched. `era-readiness-matrix` N/A.
2026-12-30: PR #243 round 3 `d05873900` — merge #259 retail SHARED; F&B IT PK-aligned seeds; `STAFF_MIGRATE_*` export; Acceptance checklist 1–6; AC-* **🟡**; gate/sell/`*.yaml` untouched. `era-readiness-matrix` N/A.
2026-12-30: PR #243 `2931ab98d` Acceptance checklist 1–6 — COVERAGE/Industry IM/PRM closeout; `check:acceptance` + `:strict` PASS; AC-* **🟡**; gate/sell/`*.yaml` untouched. `era-readiness-matrix` N/A.
2026-12-30: PR #243 merge `master` #254 + export/remap hardening (no rebuild fallback; hotel `tsc` exclude `scripts/ops`); migrate CI **24/24**; AC-* **🟡**; no gate/sell/`*.yaml`. `era-readiness-matrix` N/A.
2026-12-30: PR #243 `bf2f12c47` — orch workforce remap CLI, refresh `sub`, CRM SSO, rehearsal closeout; migrate CI **23/23**; AC-* **🟡**; no gate/sell/`*.yaml`. `era-readiness-matrix` N/A.
2026-12-30: PR #254 merge `6caf248a9` — master #255 FNB-WEB-PR1 + merged fnb UNIFIED-AUTH; Industry closeout; **🟡**; gate/sell/`*.yaml` untouched. `era-readiness-matrix` N/A.  
2026-12-30: PR #254 merge `43e0efa8e` — master #253 clinic tenant + kit rows; Industry/clinic closeout; **🟡**; gate/sell/`*.yaml` untouched. `era-readiness-matrix` N/A.  
2026-12-30: PR #254 `c40ba65c4` — backfill kit-path `pg` + `test:mdm-grant-backfill-bundles`; Industry IM/PRM **🟡**; `check:acceptance` + `:strict` PASS.  
2026-12-29: PR #243 r4 — `migrate-sql-lib.mjs` industry PK SQL regen; CI `unified-auth-migrate-sql.spec.mjs`; README finance prod **2026-12-29**; COVERAGE/IM/PRM **🟡**; `check:acceptance:strict` PASS; no gate/sell/`*.yaml`. `era-readiness-matrix` N/A.
2026-12-29: edge maintenance — PR #244 HEAD `19c2d90d7` (GO; CI 22/22 @ `4160ed215`; runbook pre-PR rollback paths). AC 🟡; `check:acceptance` + `:strict` PASS. Gate/sell/`platform.yaml` unchanged. `era-readiness-matrix` N/A.
2026-12-28: desktop root rem scale (CP-UI-SHELL-02) on `master` merge — `html` **12.8px** + rem + `lint:no-text-px`; shell-parity `support` slot kept. Not Scaffold ✅; gate/sell/`platform.yaml` unchanged. `era-readiness-matrix` N/A.
2026-12-27: PR #233 `f66664c2c` — staff migrate idempotent redeploy + pending cross-satellite alias preflight; COVERAGE orch/shared; IM/PRM **🟡**; `check:acceptance` + `:strict` PASS; no gate/sell/`*.yaml`.
2026-12-27: PR #233 — orchestrator staff migrate production bundle + `migrate-all` cutover hook; COVERAGE orch/shared; IM/PRM **🟡**; `check:acceptance:strict` PASS; no gate/sell/`*.yaml`.
2026-12-27: PR #231 Acceptance checklist HEAD `b9ffc4701` — orch gate kit `auth/staff-credential-class` subpath; `npm run test:api` scope green locally; AC-*-AUTH-UNIFIED 🟡; no gate/sell/`*.yaml`.
2026-12-27: PR #231 Acceptance checklist HEAD `13ed0d1b6` — COVERAGE actors current; CI orch `nest build`/gate jest + hotel staff-provision mocks; `check:acceptance:strict` PASS; AC-*-AUTH-UNIFIED 🟡; no gate/sell/`*.yaml`.
2026-12-27: PR #231 CI (`2d4089289`/`13ed0d1b6`) — orchestrator gate import/jest; hotel credential mocks; no COVERAGE/sell change.
2026-12-27: PR #231 CI (`0975aa217`) — secrets-scan + retail jest mocks; acceptance gates PASS; no sell/gate yaml change.
2026-12-27: PR #231 (`df8c917df`) — STAFF_PROVISIONED promotion gate + COVERAGE actor refresh; AC-*-AUTH-UNIFIED 🟡; no gate/sell yaml.
2026-12-27: PR #231 Acceptance (`f2c7c3eec`) — COVERAGE/IM/PRM closeout: bank promotion gate, kit 400+UI policy, retail audit, Finance i18n; `check:acceptance:strict` PASS. AC-*-AUTH-UNIFIED 🟡. No gate/sell/`*.yaml`.
2026-12-27: PR #231 review (`cdeaaf332`) — bank ops role assign gated; HTTP 400 + UI policy text; retail Nest audit fix; Finance login i18n; role-path inventory in PR. AC-*-AUTH-UNIFIED 🟡. No gate/sell/`*.yaml`.
2026-12-27: PR #231 review (`81e66f4ad`) — upsert DTO types; STAFF→MANAGER promotion password; Finance recent logins; COVERAGE closeout. AC-*-AUTH-UNIFIED 🟡. No gate/sell.
2026-12-27: PR #231 review-2 (`470c68059`) — manager credential tier + Finance orgNo; COVERAGE closeout. AC-*-AUTH-UNIFIED 🟡. No gate/sell.
2026-12-27: PR #231 review (`014a75d74`) — portal login, migrate abort, password policy; COVERAGE/IM sync. AC-*-AUTH-UNIFIED 🟡. No gate/sell/`platform.yaml`. `era-readiness-matrix` N/A.
2026-12-27: PR #231 brief (`8fda8116e`) — platform single staff password SoR; import labels; device logout `jti`; COVERAGE/Industry IM/PRM sync. AC-*-AUTH-UNIFIED stay 🟡. No gate/sell/`platform.yaml`. `era-readiness-matrix` N/A.
2026-12-26: Unified auth **PR5** / PR #230 (`9f455e3b7`) — eleven-shell staff support BFF (cookieSession, per-satellite key, live session); CP-SUPPORT-01 API deepen; `support-bff-staff-regression` + `e2e/unified-auth/support-session.spec.mjs`. AC-CP-SUPPORT stays 🟡 out of BE rollup. No gate/sell/`platform.yaml`. `era-readiness-matrix` N/A.
2026-12-26: PR #226 audit — cross-tenant episodic close fix, `presidio_names` Unicode hardening, embedder 384; jest guardrails 137 / support 38. AC-CP-SUPPORT / AC-PLAT-AI-GUARD / AC-PLAT-AI-MEMORY stay 🟡 out of BE rollup. Gate/sell/`platform.yaml` unchanged. `era-readiness-matrix` N/A.
2026-12-26: PR #4 / #223 — `@era/ai-agent-memory` HEADLESS (jest 18, review hardening: full-field PII, pgvector column probe, surface/outcome SQL); orch migration + Dockerfile. AC-PLAT-AI-MEMORY 🟡 out of BE rollup. Support memory read wiring deferred. Gate/sell/`platform.yaml` unchanged. `era-readiness-matrix` N/A.
2026-12-26: PR #221 — support `@era/ai-guardrails` default `shadow` (ADR PR #3); Dockerfile + fail-open + enforce hold; AC-CP-SUPPORT / AC-PLAT-AI-GUARD stay 🟡 out of BE rollup. Gate/sell/`platform.yaml` unchanged. `era-readiness-matrix` N/A.
2026-12-26: PR #218 — support launcher in header `support` slot (shell-parity); Finance unconfigured placeholder only. AC-CP-SUPPORT stays 🟡 out of BE rollup. Does not change rollup or sell. `platform.yaml` untouched. `era-readiness-matrix` N/A.
2026-12-26: `@era/ai-guardrails` library (PLAT-AI-GUARD-01 / AC-PLAT-AI-GUARD) landed in PR #219 — HEADLESS package + unit negatives only. Support/CRM integration stays future PR #3 / #6–#7. AC-PLAT-AI-GUARD 🟡 out of BE rollup (not Scaffold ✅). Does not change the rollup. `platform.yaml` untouched. `era-readiness-matrix` N/A.
2026-12-21: org membership deactivation is API/SCREEN on `/settings/team`. AC-CP-TEAM-ACCESS stays 🟡 out of BE rollup (not Scaffold ✅). Restore, invite, and access approval reject OWNER and roles cloned from OWNER. Buyer-portal admin JWT requires an active membership. AC-CP-WF is not reopened. Does not change the rollup. `platform.yaml` untouched. `era-readiness-matrix` N/A.
2026-12-11: omnichannel support is API/SCREEN. AC-CP-SUPPORT stays 🟡 out of BE rollup (not Scaffold ✅). Does not change the rollup. `platform.yaml` untouched. `era-readiness-matrix` N/A.  
2026-12-10: managed secrets are read inside the caller, and each Nest process loads the snapshot before `NestFactory.create`. AC-CP-SECRETS stays 🟡 out of BE rollup (not Scaffold ✅). No new screen. Rollup stays Gate ✅ · BE 🟡 · UI 🟡 · Demo 🟡 · Pilot [ ]. `platform.yaml` untouched.  
2026-12-10: OTP pepper seed generates `BANK_DBO_OTP_PEPPER` when the container value is empty. AC-CP-SECRETS stays 🟡 out of BE rollup. PII and audit keys are never generated. Gate/sell/`platform.yaml` unchanged.  
2026-12-10: nine managed secrets. Production reads them only from `era_managed_secrets`. AC-CP-SECRETS stays 🟡 out of BE rollup (not Scaffold ✅). SuperAdmin `/settings/secrets` is SCREEN, not SHOW. The pg reader stays off the client barrel and does not change gate or sell. Rollup stays Gate ✅ · BE 🟡 · UI 🟡 · Demo 🟡 · Pilot [ ]. `platform.yaml` untouched.  
2026-12-10: production reads only its own service token and guest QR secret. AC-CP-CFG stays Scaffold ✅. Rollup, Gate, Pilot, and `platform.yaml` unchanged.  
2026-12-06: `PAYMENT_WEBHOOK_SECRET` is passed to orchestrator and finance-core. AC-CP-BILL stays Scaffold ✅. Rollup, Gate, Pilot, and `platform.yaml` unchanged.  
2026-12-06: folklore `CHANGE_ME` (`_` or `-`) omitted from Sync/desired-state; real SSO and event token still copy. Rollup, Gate, Pilot, and `platform.yaml` unchanged. job id strips `:`, including clinic and staff fan-out. FIN-02 stays HEADLESS. Does not change the rollup.  
**BE honesty:** Wave 7 greened AUTH/BILL/MDM/WF/SA/INT/BIND/CFG. TOPO stays in rollup 🟡. Playbook: [BE-OPEN-AND-TOPO-RETURN.md](./BE-OPEN-AND-TOPO-RETURN.md).

---

## Wave board

| Wave | Gate | AC rollup (from Matrix) | Pilot-ready | Notes / log |
|------|------|-------------------------|-------------|-------------|
| W0 baseline | gate[x] | 🟡 | [ ] | reports/platform-stage-W0-signoff.md scaffold-gate-pass |
| W1 honesty | gate[ ] | ❌ | [ ] | Close P0 residuals; UAT lab signoff; topology placement still open |
| W7 Green BE | gate[x] | 🟡 | [ ] | Eight AC Scaffold ✅ + negatives; TOPO in rollup → edition BE 🟡 |
| W8 Green BE | gate[x] | 🟡 | [ ] | TOPO excl. reverted; TOPO in rollup; pool/migrate not sellable |

## Backlog

| ID | Item | Status | Proof |
|----|------|--------|-------|
| S-1 | Stage-gate script green + signoff | [~] | `scripts/run-platform-stage-gate.mjs` |
| S-2 | Pilot lab UAT-SMOKE signed | [ ] | `era-orchestrator/doc/UAT-SMOKE-PLATFORM.md`, `UAT-SMOKE-RBAC.md` |
| S-3 | Field / customer sign-off | [ ] | — |
| S-4 | Deployment topology program | [~] | Waves 0–18 + PlacementBatch (Start→DONE; hash/disk preflight; OrgFullSliceV2 hotel+clinic; freeze 423+cron skip; smoke login; UI banner/rollback): bind + runtime-config + SHARED-ready schema/filter + two-org UAT outline. **Open:** field UAT / live blob copy / remaining sat full-org routes / live SHARED pool ops / sellable migrate — not sellable as SaaS pool. **2026-11-25** clinic Sync header reader does not close the pool: finance Sync still 400, and the clinic public URL is still empty until Sync. Gate/sell unchanged |
| S-5 | BE deepen → Scaffold ✅ (excl. TOPO) | [x] | IM + `apps/api/src/**/cp-*-negative.spec.ts` (Wave 7) |
| S-BILL-T3 | TIER_3 à-la-carte module toggle (retire ENTERPRISE_ALL_MODULES) | [~] | Orch + Finance mirror; `billing-toggle-tier.spec.ts`; Nest toast siblings; UAT-SMOKE-PLATFORM E-C.7; CP-BILL-OWNER-01 API; gate/sell unchanged |
| S-BILL-SYNC | Toggle/bundle/connect → `syncForOrg` + F&B submodule CP-first gate | [~] | ADR; notify + F&B buffet CP-first (incl. partial-snapshot fallback); kit `onSharedOrgSnapshot` pull test; `synced:false` on modal/workforce/connect; **2026-11-29** SHARED Connect upserts pool `SatelliteEndpoint` before Sync; UAT E-C.7 / FB-5; API; gate/sell unchanged |
| S-FIRST-ORG | First self-register org multi-tenant (empty launcher, Finance SSO org, CRM launch) | [~] | 2026-11-29 lab deepen + second-pass — ORCH-01 / CP-HOME / CP-LAUNCH / CP-BIND API; empty workspace; Finance claims-org; hotel `BusinessDay` org-scope; LOCAL_UAT first-org smoke; **not** Pilot / not sell / `platform.yaml` untouched |
| S-HOME-SHELL | Control Home Platform shell + Structure deepen | [~] | 2026-11-30 — owner Add department; PlatformAppsShell on 5 URLs; grouped switcher; outlets hint; CP-HOME/STRUCTURE API/SCREEN; **not** Pilot / sell / `platform.yaml` untouched |
| S-SA-ORG-SHELL | Platform org console tab body unify | [~] | 2026-11-30 — `OrgTabFrame` / section / list-row; second-pass shared sat labels + payments Field modals + toast dismiss; CP-SA-CONSOLE / PAY-METHODS / ACCESS / CHANNELS stay API/SCREEN; **not** Pilot / sell / `platform.yaml` untouched |
| S-6 | TOPO in BE rollup + return playbook | [x] | [BE-OPEN-AND-TOPO-RETURN.md](./BE-OPEN-AND-TOPO-RETURN.md); TOPO 🟡 paints BE |
| S-7 | Org legal/branding profile (CP-ORG-PROFILE-01) | [~] | API+SCREEN + Sync `orgProfile`; dual-edit cutover; F&B/Retail `printChrome` + Outlet contacts; backfill script; AC 🟡 out of BE rollup; UAT open; **not** a gate/sell change |
| S-WF-JOB | Job architecture (CP-WF-JOB-01 / AC-CP-WF-JOB) | [~] | API+SCREEN 2026-10-30 — grades/jobs, position parent, employment/hire managers, org-chart, extended route kinds, nav `org` gate; AC 🟡 out of BE rollup; COVERAGE Status=API; UAT open; **2026-11-25** Nafta staging ops seed (regime/hours/managers/shifts) — data only, **not** a gate/sell/`ga` change |
| S-WF-CON-STAFF | Construction on CP hire / Login & access + fan-out | [x] | `industry_construction` in WORKFORCE_UI + OPERATIONAL keys; `CONSTRUCTION_API_URL`; CN-STAFF-01; UAT hire→login open — not SHIPPED / gate/sell change |
| S-WF-JOB-BANDS | Grade salary bands UI (`minSalary`/`maxSalary` on `/job-architecture`) | [ ] | Deferred debt — [ADR cp-workforce-job-architecture](../adr/cp-workforce-job-architecture.md) § Deferred debt. Finance remains payroll SoR; no empty-band UI pretend. |
| S-WF-JOB-CHART-DND | Drag-edit org chart (`/org-chart`) | [ ] | Deferred debt — same ADR. Chart read-only; forms edit parents. |
| S-NEST-API | Industry satellite API Nest cutover (hotel first) | [~] | 2026-11-12 code cutover: Nest serves industry HTTP, Next keeps UI. Not Scaffold ✅, not SHIPPED, not Pilot. Gate/BE/Demo/Sell and `platform.yaml` unchanged. [ADR](../adr/industry-satellite-api-nest-migration.md) |
| S-CONTROL-HOME | Control Home + topology + 7d grace + SA cutover | [~] | 2026-11-03 API+SCREEN + closeout; **2026-12-28** F&B CP→sat commercial outlet materialize (3А) create/update/delete + backfill; other satellites materialize open. Gate/BE/Pilot/edition **unchanged** (`mvp`, TOPO paints BE 🟡). UAT/SHOW open |
| S-CHANNELS | Satellite integration channels (CP-CHANNELS-01) | [~] | 2026-11-06 peer-links parity — 10 mesh sats `/admin/links` + ChannelEdgeCard UX; SHARED pool self-URL smoke; retail POS edition hide/disable folio+settlement like F&B. Still not Scaffold ✅ (human UAT → SHOW/SHIPPED **out of wave**); Auto FOLIO PLATFORM = CODE_LEGACY only; sell/`ga` unchanged |
| S-CHANNELS-LINKS-REST | `/admin/links` retail + finance + auto (+ wholesale/logistics/construction/CRM) | [x] | 2026-11-06 — kit wrappers + hotel OpsShell SETTINGS + finance panels/i18n; mesh parity checklist closed |
| S-CHANNELS-RETAIL-GATE | Retail FOLIO_POST/SETTLEMENT fail-closed | [x] | 2026-11-06 — bridge + `/api/edition` + POS UI reads `folioPostEnabled`/`settlementEnabled` (parity with F&B OrdersPanel) |
| S-CHANNELS-REVENUE | `REVENUE_EVENT` fail-closed on finance dispatch | [x] | 2026-11-06 — assert before F&B CLOSE/Z-close + hub settlement-confirmed; retail PAID/return/hub-settle/Z-close + events/dispatch; clinic visit/procedure/lab/hub-settle + events/dispatch; room-charge skips revenue |
| S-CHANNELS-OPS-HANDOFF | `OPS_HANDOFF` wholesale→retail PLATFORM pair | [~] | Deferred honest: enum + desired edges landed; `assertChannelEnabled` waits first S2S call-site — do not invent consumers |
| S-CHANNELS-READ-LEGACY | `READ_STATUS` + UI `CODE_LEGACY` | [~] | Deferred honest: `CHANNEL_LEGACY_HINTS` UI only; `READ_STATUS` PLATFORM rows still none |
| S-DOC-REGISTER | Document register (CP-DOC-01) | [~] | 2026-11-10 cycle 4 — reply-to, file text before route start, template step edit blocked on an open route, ALL waiting list, reject can reopen an earlier step. API/SCREEN. Not Scaffold ✅, not SHIPPED, not Pilot |
| S-COMMS-HUB | Messaging Comms Hub (CP-COMMS-01) | [~] | 2026-11-06 — `comms_*` + `IN_APP` migrated on stand; Nest `/v1/comms/*` + Control Home inbox (create/reply/recipients); IN_APP outbox scoped to JWT user; orch image next ship; orch-only; COVERAGE SCREEN not SHIPPED (UAT open, not wave goal) |
| S-GUEST-APP | Guest phone brand + catalog + live preview + Expo shell (CP-GUEST-APP-01/02/03) | [~] | 2026-11-11 — OrgOwner Guest app + catalog + form-state phone preview; AC-CP-GUEST-APP + AC-CP-GUEST-APP-CATALOG + AC-CP-GUEST-APP-PREVIEW 🟡; COVERAGE API/SCREEN; not SHIPPED; gate/sell/`platform.yaml` unchanged; readiness-matrix N/A. 2026-11-12 — Hotel phone chrome/exchange deepen only; Platform AC/gate/sell unchanged |
| S-SITE | Public marketing site (CP-SITE-01/02/03 / AC-CP-SITE) | [~] | 2026-12-21 — Stage 1 catalog 13×20 + locale llms; CP-SITE-03 pSEO `site_pseo_pages`, Super Admin `/pseo`, wave-1 ~276 pages. AC 🟡 out of BE rollup; COVERAGE API; UI SCREEN; UAT open; **not** gate/sell/`ga`; `era-readiness-matrix` N/A |
| S-MAINT | Edge maintenance mode (CP-MAINT-01 / AC-CP-MAINT) | [~] | 2026-12-29 — PR #244 `19c2d90d7`; GO after runbook §5 fix (`traefik/dynamic.yml` → `/etc/traefik/dynamic.yml`). AC 🟡. Droplet UAT open. Not Scaffold ✅ / not SHIPPED / not Pilot |
| S-SECRETS | Encrypted store for nine platform secrets (CP-SECRETS-01) | [~] | 2026-12-10 — table + SuperAdmin `/settings/secrets` (name, source, date; no value). Production ignores env. pg reader is server-only. AC-CP-SECRETS 🟡 out of BE rollup. Not Scaffold ✅, not SHIPPED, not Pilot. Gate/sell/`platform.yaml` unchanged |
| S-SUPPORT | Omnichannel AI support (CP-SUPPORT-01 / AC-CP-SUPPORT) | [~] | 2026-12-26 — PR #5/#226 enforce + memory; per-org episodic on tracker close (`support-memory-episode.spec.ts`). PR #3 guardrails default `shadow`. Launcher in 13 shells, `platform-web` `/support`, tracker, hourly report. WhatsApp/Telegram send stays mock. AC 🟡 out of BE rollup. COVERAGE API. UI SCREEN. UAT open. Not Scaffold ✅, not SHIPPED, not Pilot. Gate/sell/`platform.yaml` unchanged |
| S-AI-GUARD | Shared AI guardrails package (PLAT-AI-GUARD-01 / AC-PLAT-AI-GUARD) | [~] | 2026-12-26 — PR #219 library; PR #5/#226 `presidio_names` jest **137**; PR #3 support `shadow`; CRM PR #6/#228 `llm_assist` HEADLESS (`S-AI-CRM`). AC 🟡 out of BE rollup. Not Scaffold ✅, not SHIPPED, not Pilot. Gate/sell/`platform.yaml` unchanged |
| S-AI-MEMORY | Shared AI agent memory package (PLAT-AI-MEMORY-01 / AC-PLAT-AI-MEMORY) | [~] | 2026-12-26 — PR #4 / #223 library jest **19** + migration `vector(384)`; PR #5/#226 support bridge; CRM PR #6/#228 episodic + pgvector in CRM DB (`S-AI-CRM`). AC 🟡 out of BE rollup. HEADLESS. Not Scaffold ✅, not SHIPPED, not Pilot. Gate/sell/`platform.yaml` unchanged |

Markers: `[ ]` · `[~]` · `[x]` · `[blocked]` · Gate: `gate[x]`
