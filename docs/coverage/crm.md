# Coverage — crm

Update **this** file when a crm capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## Production calendar (reference data)
| ID | Capability | OpsUI | SatAdmin | OrgOwner | Status | Blocker |
|----|------------|-------|----------|----------|--------|---------|
| CRM-CAL-01 | CRM lead follow-up business days | Y `/leads` | Y | — | SHIPPED | +N business days picker |

## Industry VÖEN preview (platform gateway target; legacy Finance BFF pre-W2)
| ID | Capability | OpsUI | SatAdmin | Status | Blocker |
|----|------------|-------|----------|--------|---------|
| CRM-VOEN-01 | CRM lead company VÖEN | Y | Y | SHIPPED | Persisted on lead (v3.0 M11) |
| ID | Capability | OpsUI | SatAdmin | Status | Notes |
|----|------------|-------|----------|--------|-------|
| CRM-PARTY-01 | Lead party profile (individual + legal) | Y `/leads`, `/leads/[id]` | Y | SHIPPED | `partyKind`, stage gates, FIN/MDM |
| CRM-PARTY-02 | Partner prospect tag + filter | Y | Y | SHIPPED | `prospectType=PARTNER` |
| CRM-IMPORT-01 | CSV/XLSX prospect import | — | Y `/admin/import` | SHIPPED | e-taxes enriched columns + dedup |
| CRM-IMPORT-02 | Activity sector on lead | Y | Y | SHIPPED | `donor_sectors` → `activitySector` |
| CRM-CONV-01 | Finance auto-counterparty on convert | — | HEADLESS | SHIPPED | extended `SATELLITE_CRM_LEAD_CONVERTED` |
| CRM-RBAC-01 | Role×permission matrix + custom roles (Variant A): system packages, clone, Reset, assign; page + API grant doors (lead assign, import, pipeline rules) | OpsUI nav and assign control by grant | SatAdmin `/admin/access` (`SALES_LEAD`) | API | UI class SCREEN; ADR [crm/crm-domain-permissions-and-rbac](../adr/crm/crm-domain-permissions-and-rbac.md); AC-CRM-RBAC 🟡; UAT-SMOKE CRM-RBAC-01 open — not SHIPPED. Catalog v2: entity grid; `useCan(ACCESS_MANAGE)` read-only + clone/delete ModalShell; mutate guards on create/patch/assign/delete (second-pass 2026-11-30). A missing screen grant opens `/access-denied`; the session stays. |
| CRM-USERS-01 | Local staff/bot users create/edit + Orch workforce staff-provision | Doc Y · OpsUI — · SatAdmin Y `/admin/users` (+ Access/Settings deep-link) · OrgOwner Y (bypass) · SuperAdmin — | SCREEN | `POST/PATCH /api/admin/users` + `POST /api/integration/staff-provision`; GET list any-of view grants; DISABLED login refuse after role refresh; `User.cpEmploymentId` / `globalPersonId` / `positionTitle`; catalog `screen:admin.users` v4; `__tests__/staff-provision.spec.ts`; seed `npm run db:seed:demo`; UAT-SMOKE CRM-USERS-01 open — **not SHIPPED** / not SHOW |
| ID | Capability | OpsUI | SatAdmin | Status | Notes |
|----|------------|-------|----------|--------|-------|
| CRM-INT-01 | Integrations kit + admin connections | Doc Y · OpsUI — · SatAdmin Y `/admin/integrations` (+ Meta OAuth, webhooks/API keys, extensions for AZ/RF PBX) · OrgOwner — · SuperAdmin — | API | Kit K1–K8; hooks `…/:publicId/*` + prefetch/`respond` (duplicate still vendor ACK); public hook `Not found` anti-oracle; P2 `blocked://`; admin SCREEN + i18n; keys/UAT open — **not SHIPPED**. ADR [crm/06](../adr/crm/06-vendor-public-api-reference.md); AC-CRM-INT 🟡 |
| CRM-ENT-01 | Contact / Company entities (M23) | Doc Y · OpsUI Y `/parties` · SatAdmin — · OrgOwner — · SuperAdmin — | SCREEN | `GET/POST /api/companies|contacts` + `/parties`; DATA_TABLE + ModalShell create + empty CTA (UI deepen 2026-11-30); MDM/Finance remain legal SoR; UAT open — not SHIPPED |
| CRM-MERGE-01 | Lead duplicate merge | Doc Y · OpsUI Y `/leads/[id]` · SatAdmin — · OrgOwner — · SuperAdmin — | SCREEN | `POST /api/leads/merge` + lead-card merge; ENTITY_REF pick + ModalShell confirm; lead-card mutations on `showApiError`/`showSuccess` (second-pass 2026-11-30); both lead ids `assertLeadInScope`; UAT open — **not SHIPPED** |
| CRM-CF-01 | Custom fields + tags | Doc Y · OpsUI Y `/leads/[id]` · SatAdmin Y `/admin/custom-fields` · OrgOwner — · SuperAdmin — | SCREEN | CustomFieldDef admin + lead values/tags; UAT open — not SHIPPED |
| CRM-KPI-01 | Sales goals plan-fact | Doc Y · OpsUI Y `/reports` · SatAdmin — · OrgOwner — · SuperAdmin — | SCREEN | SalesGoal + fact on reports; goals period DatePicker (UI deepen 2026-11-30); UAT open — not SHIPPED |
| CRM-PAY-01 | Payment status on lead (E5) | Doc Y · OpsUI Y `/leads/[id]` · SatAdmin — · OrgOwner — · SuperAdmin — | SCREEN | Display/link + mark paid (`showApiError`/`showSuccess`); PSP orch/Finance only; UAT open — not SHIPPED |
| CRM-BOT-01 | Bot lite auto-reply | Doc Y · OpsUI — · SatAdmin Y PipelineRule `autoReply` · OrgOwner — · SuperAdmin — | API | MESSAGE_IN → outbox sendText; no visual builder; UAT open — not SHIPPED |
| CRM-PWA-01 | Field PWA shell | Doc Y · OpsUI Y manifest/SW · SatAdmin — · OrgOwner — · SuperAdmin — | SCREEN | `manifest.webmanifest` + `sw.js`; UAT open — not SHIPPED |
| CRM-INBOX-01 | Bidirectional inbox (WA/TG/IG/email/Viber/VK/MAX/FB…) | Doc Y · OpsUI Y `/inbox` · SatAdmin — · OrgOwner — · SuperAdmin — | API | Conversations scoped; filters + `?c=` deep-link + lead title sidebar (UI deepen 2026-11-30); captcha anti-oracle; empty rail CTA → integrations; Meta UAT open — **not SHIPPED**. AC-CRM-INBOX 🟡 |
| CRM-TEL-01 | Telephony calls + click-to-call | Doc Y · OpsUI Y `/leads/[id]` calls + RINGING toast · SatAdmin Y extensions (asterisk/zadarma/novofon/mango/sipuni/gravitel/VATS/VirtualATS) · OrgOwner — · SuperAdmin — | API | Originate tenant-bound; SSE toast; `call.recording` apply + `fetchRecording`→HTTPS only; VirtualATS/Gravitel/Mango/Sipuni/VATS/RT; PBX duration/recording; UAT/keys open — **not SHIPPED**. AC-CRM-TEL 🟡 |
| CRM-TASK-01 | Tasks (types, due, assignee) + ICS feed | Doc Y · OpsUI Y home today/overdue · SatAdmin — · OrgOwner — · SuperAdmin — | API | `/api/tasks` + home; complete assignee/lead-scope; orphan list assignee-gated; ICS; UAT open — **not SHIPPED**. AC-CRM-TASK 🟡 |
| CRM-PIPE-01 | Configurable pipelines/stages + Digital Pipeline lite | Doc Y · OpsUI Y `/leads` + card `stageId` · SatAdmin Y `/admin/pipelines` + templates + rules · OrgOwner — · SuperAdmin — | API | Board+detail↔PipelineStage; EraListFilterBar + board CatalogField + follow-up DatePicker (UI deepen 2026-11-30); `stageId` → `validatePartyForStage`; create default pipeline; GET `LEADS_READ`; UAT open — **not SHIPPED**. AC-CRM-PIPECFG 🟡 |
| CRM-UNSORT-01 | Unsorted inbound leads | Doc Y · OpsUI Y `/unsorted` · SatAdmin — · OrgOwner — · SuperAdmin — | API | `isUnsorted` + `/api/unsorted` Accept/Link/Reject; DATA_TABLE + Link `ENTITY_REF` + empty CTA (UI deepen 2026-11-30); Link target `assertLeadInScope`; UAT open — **not SHIPPED**. AC-CRM-UNSORT 🟡 |
| CRM-RPT-01 | Funnel reports | Doc Y · OpsUI Y `/reports` · SatAdmin — · OrgOwner Y (read) · SuperAdmin — | API | History + dwell + first response; optional `pipelineId` filter; zero-state bar + goals DatePicker (UI deepen 2026-11-30); Demo open — **not SHIPPED**. AC-CRM-RPT 🟡 |
| CRM-SCOPE-01 | Record-level lead scope own/group/all | Doc Y · OpsUI Y · SatAdmin Y access · OrgOwner — · SuperAdmin — | API | List ownerId-intersect; LEADS_EXPORT≠all; orphans gated; task complete scoped; SSE RINGING scoped; UAT open — **not SHIPPED**. AC-CRM-SCOPE 🟡 |
| CRM-ACT-01 | Lead activity timeline | Doc Y · OpsUI Y `/leads/[id]` timeline · SatAdmin — · OrgOwner — · SuperAdmin — | API | Writers (normalizer/stage/convert) + lead-card feed SCREEN; card actions toast via kit (second-pass); UAT open — not SHIPPED. AC-CRM-ACT 🟡 |

## AI assist and agent memory (P2 / E12)

| ID | Capability | OpsUI | SatAdmin | API | Notes |
|----|------------|-------|----------|-----|-------|
| CRM-AI-01 | `llm_assist` guardrails + agent memory (E12) | — | Y `/api/admin/ai-policy` (commercial + guardrails JSON; no dedicated page) | Y [h] `POST /api/conversations/:id/ai/draft` → `draftText` (customer hold) + `staffDraft` (manager review); `PATCH /api/conversations/:id` (close → episodic); lead WON/LOST episodic | **Actors:** Doc Y · OpsUI — (inbox draft UI deferred) · SatAdmin Y (`/api/admin/ai-policy`) · Sales scoped (`api:llm_assist.draft` + conversation scope) · OrgOwner — · SuperAdmin —. **2026-12-26 PR #7 / [#229](https://github.com/china630/era-365/pull/229):** default **`enforce`** + **`draft_only`** (no `auto_send`); allowed drafts → `draftOnly=true`, `enforceBlocked=false`, redacted `staffDraft`; violations / faults → hold only (no raw blocked text to staff). Relax via `AI_GUARDRAILS_MODE` / `CRM_AI_GUARDRAILS_MODE` / org JSON. **PR #6 / [#228](https://github.com/china630/era-365/pull/228):** tenant `commercialPolicyJson`; empty `discountLevels` → `DISCOUNT_POLICY_UNCONFIGURED`. Memory: `@era/ai-agent-memory` + migration `20261226174500_crm_ai_guardrails_memory`. Jest **291** pkg (`crm-llm-assist-draft.spec.ts` + guardrails/scope/PATCH RBAC). **Post-merge master PR #227 into [#229](https://github.com/china630/era-365/pull/229)** (`051b9663f`): enforce + `UNIFIED-AUTH-01` BFF unchanged. HEADLESS — not SHIPPED. AC-CRM-AI-GUARD 🟡. |

**Prior:** **2026-12-26 (PR #4 / [#223](https://github.com/china630/era-365/pull/223) / PLAT-AI-MEMORY-01):** shared library + orch migration only ([ADR](../adr/ai-agent-memory-shared.md)).

## Unified staff auth

| ID | Capability | Doc | API | OpsUI | SatAdmin | OrgOwner | SuperAdmin | Status | Blocker |
|----|------------|-----|-----|-------|----------|----------|------------|--------|---------|
| UNIFIED-AUTH-01 | Unified staff login + `era_crm_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y orch identifier; admin + workforce orchestrator-first provision + **`handleSatelliteStaffLogoutRequest`** (`fc97fe3a3`); migration Prisma User+Role SQL; Nest + BFF (`verifySatelliteSession` on GET /api/auth/session); `STAFF_SESSION_SERVICE_KEY` → `era_<service>_session`; `control_plane_user_id` + `session_version` migration; PR5 (#230) `nest/support-bff-config` → `industry_crm` on `/api/support/*path` | Y `/login` (`loginId`) + `/sso/callback` + header support | — | Y launcher SSO | — | API | PR #231 login/PIN restore. **Actors:** Doc Y · OpsUI Y SCREEN (`/login`, `/sso/callback`, header support widget) · SatAdmin — · OrgOwner Y launcher SSO · SuperAdmin —. PR #227 + re-audit (`efb227011`): cookie chain, loaders, `/api/auth/me` + refresh-permissions `OR controlPlaneUserId|id`; Next `instrumentation*` → `sat-bff-config` (RSC cookies); kit `auth/cookie-header`. PR #229 merge `051b9663f` (master #227): CRM-AI-01 **enforce** unchanged. `e2e/unified-auth/` + kit negatives; multi-org UAT open; guest/agency/buyer/portal untouched; AC-CRM-AUTH-UNIFIED 🟡 — not SHIPPED |
