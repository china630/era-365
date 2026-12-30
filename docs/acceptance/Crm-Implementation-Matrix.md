# CRM — Implementation Matrix (AC / Scaffold BE)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.2  
**Not readiness:** for sell/show/UI use [`Crm-Product-Readiness-Matrix.md`](./Crm-Product-Readiness-Matrix.md)  
**Coverage facts:** [`COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md)

**Legend:** Scaffold ✅ / 🟡 / `[ ]` · Pilot-ready `[x]` / `[ ]` / ⏸  
**Scaffold ✅** only with PRD wording + negative path + no Critical residual + not field-intent.

**BE deepen (2026-08-17):** Green Scaffold BE wave 3 — `__tests__/crm-pipe-negative.spec.ts`, `crm-party-negative.spec.ts`.  
**Wave 8 (2026-08-18):** AC-CRM-WA excluded from Scaffold BE rollup (Hotel INT pattern); stays Scaffold 🟡 / External ⏸.

---

## AC rollup

| AC ID | Intent (PRD) | Scaffold | Pilot-ready | Proof | Notes / COVERAGE |
|-------|--------------|----------|-------------|-------|------------------|
| AC-CRM-PIPE | Pipeline + lead score + automation | ✅ | [ ] | `__tests__/crm-pipe-negative.spec.ts` | Negative: module gate 403; assign grant deny (`api:leads.assign`); stage party gate |
| AC-CRM-PARTY | Party profile / FIN-MDM / Finance CP | ✅ | [ ] | `__tests__/crm-party-negative.spec.ts` | Negative: module gate 403; VÖEN/company/phone; import deny |
| AC-CRM-WA | WhatsApp Business API stage hook | 🟡 | [ ] | Orch + CRM hook | External ⏸ — vendor WhatsApp; **excluded from Scaffold BE rollup** (Hotel INT) |
| AC-CRM-TENANT | SHARED pool: `organizationId` on ops rows + per-request Nest/worker bind | 🟡 | [ ] | CP-TENANT-01; orch pool list once per tick (no cache; DEDICATED rebind `crm-worker-tenant-bind.spec.ts`); **SHARED negative:** org A worker failure must not skip org B (`crm-worker-shared-isolation.spec.ts` **6**); fixed `lastError` (email/OAuth/calendar); calendar partial-fail keeps `ERROR` + routing (`calendar-sync.service.spec.ts` **4**); DEDICATED errors propagate; `prismaRouting` for `publicId`/ICS; `check:nest-request-tenant` enforce + `email.poller.ts` backgroundJobs; Postgres **7** + idle **5**; `tsc` + `npm run build` + jest **306**; CI `crm-integration.yml` | **Excluded from Scaffold BE rollup.** Not Scaffold ✅ (no live SHARED pool / field multi-org soak UAT) |
| AC-CRM-RBAC | Configurable role×permission matrix + custom roles (Variant A) | 🟡 | [ ] | `crm-rbac` + doors/inventory; `/admin/access` entity grid; `useCan` read-only + clone/delete ModalShell; create/patch/assign/delete gated `canManage` | **Out of BE rollup** until field UAT; do not flip Scaffold ✅ without Pilot evidence |
| AC-CRM-USERS | Local staff/bot users + Orch staff-provision | 🟡 | [ ] | CRM-USERS-01; `/admin/users` create/edit; DISABLED login refuse; GET list view grants; `staff-provision.spec.ts`; hotel/clinic parity | **Out of BE rollup.** SCREEN; no Scaffold ✅ without PRD negatives + UAT — not SHIPPED |
| AC-CRM-SEL | SelectionPackage + items (post-sale) | 🟡 | [ ] | CRM-SEL-01; convert seeds OPEN package; `/leads/[id]` ModalShell add item | **Out of BE rollup.** SKU `crm_selections`; playbook SCREEN; not SHIPPED. |
| AC-CRM-WAR | WarrantyCase on lead | 🟡 | [ ] | CRM-WAR-01; `/leads/[id]` ModalShell; create asserts lead scope | **Out of BE rollup.** SKU `crm_warranty`; SCREEN; not SHIPPED. |
| AC-CRM-INT | Integrations kit + admin connections | 🟡 | [ ] | CRM-INT-01; kit K1–K8; prefetch/respond + duplicate ACK; P2 blocked; orch WA v21 | **Out of BE rollup.** API/SCREEN; no Scaffold ✅ without PRD negatives + UAT |
| AC-CRM-ENT | Contact / Company | 🟡 | [ ] | CRM-ENT-01; `/parties` DATA_TABLE + ModalShell create (UI deepen) | **Out of BE rollup.** SCREEN; UAT open |
| AC-CRM-MERGE | Lead merge | 🟡 | [ ] | CRM-MERGE-01; ENTITY_REF + ModalShell confirm; lead-card toasts `showApiError`/`showSuccess`; both ids in scope | **Out of BE rollup.** SCREEN; UAT open — not Scaffold ✅ |
| AC-CRM-CF | Custom fields + tags | 🟡 | [ ] | CRM-CF-01; `/admin/custom-fields` + lead card | **Out of BE rollup.** SCREEN; UAT open; MSM.az adapter blocked on vendor spec |
| AC-CRM-KPI | Sales goals plan-fact | 🟡 | [ ] | CRM-KPI-01; SalesGoal + `/reports` | **Out of BE rollup.** SCREEN; UAT open |
| AC-CRM-PAY | Payment status E5 | 🟡 | [ ] | CRM-PAY-01; lead card + `/api/leads/:id/payment` | **Out of BE rollup.** SCREEN; no PSP in CRM |
| AC-CRM-BOT | Bot lite auto-reply | 🟡 | [ ] | CRM-BOT-01; PipelineRule `autoReply` | **Out of BE rollup.** API; no visual builder |
| AC-CRM-PWA | Field PWA | 🟡 | [ ] | CRM-PWA-01; manifest + SW | **Out of BE rollup.** SCREEN shell |
| AC-CRM-INBOX | Bidirectional inbox | 🟡 | [ ] | CRM-INBOX-01; filters + `?c=` + lead title (UI deepen); orphans gated; challenge anti-oracle | **Out of BE rollup.** API/SCREEN; Meta sandbox UAT open — not Scaffold ✅ |
| AC-CRM-TEL | Telephony | 🟡 | [ ] | CRM-TEL-01; call.recording + fetchRecording HTTPS; VirtualATS/Gravitel/Mango/Sipuni/VATS; PBX | **Out of BE rollup.** API/SCREEN; keys/field UAT open — not Scaffold ✅ |
| AC-CRM-TASK | Tasks | 🟡 | [ ] | CRM-TASK-01; home + complete scope + orphan list assignee-gated + ICS | **Out of BE rollup.** SCREEN home; UAT open — not Scaffold ✅ |
| AC-CRM-PIPECFG | Configurable pipelines/stages + Digital Pipeline lite | 🟡 | [ ] | CRM-PIPE-01; EraListFilterBar + board CatalogField + DatePicker follow-up (UI deepen); party gate; GET LEADS_READ | **Out of BE rollup.** SCREEN admin/board/card; UAT open — not Scaffold ✅ |
| AC-CRM-UNSORT | Unsorted inbound leads | 🟡 | [ ] | CRM-UNSORT-01; DATA_TABLE + Link ENTITY_REF (UI deepen); Accept/Link/Reject scoped | **Out of BE rollup.** API+SCREEN; UAT open — not Scaffold ✅ |
| AC-CRM-RPT | Funnel reports | 🟡 | [ ] | CRM-RPT-01; funnel + goals DatePicker (UI deepen); dwell + first-response | **Out of BE rollup.** API/SCREEN; Demo open — not Scaffold ✅ |
| AC-CRM-SCOPE | Record-level lead scope | 🟡 | [ ] | CRM-SCOPE-01; export≠all; orphans; complete; SSE RINGING scoped | **Out of BE rollup.** Scaffold ✅ blocked until PRD negatives + field UAT; stay 🟡 |
| AC-CRM-ACT | Activity timeline | 🟡 | [ ] | CRM-ACT-01; writers + lead-card feed | **Out of BE rollup.** Feed on `/leads/[id]`; UAT open |
| AC-CRM-AI-GUARD | LLM assist + five-layer guardrails + agent memory (E12) | 🟡 | [ ] | CRM-AI-01; ADR [ai-guardrails-shared](../../adr/ai-guardrails-shared.md); jest **291** — `crm-llm-assist-draft.spec.ts` (`draftConversationReply` allowed/blocked/discount/payment/PII/outbound fault), `crm-guardrails*.spec.ts`, scope + PATCH RBAC; migration `20261226174500_crm_ai_guardrails_memory`; PR #7/#229 enforce + `draft_only` staff vs customer hold | **Out of BE rollup.** No PRD AC sentence + no field UAT → stays 🟡 (not Scaffold ✅). HEADLESS negatives: enforce distinguishes `enforceBlocked` vs allowed `draftOnly`; blocked drafts never returned raw to `staffDraft`. Shadow via env/org JSON. Inbox UI open. |

**Edition / wave rollup (BE only)** = worst(PIPE, PARTY) → **✅**.  
AC-CRM-WA remains 🟡 and is **out of Scaffold BE rollup** until vendor WhatsApp leaves External. Do **not** mark WA Scaffold ✅.  
AC-CRM-TENANT is 🟡 (schema+filter) and stays **out of Scaffold BE rollup** until a live SHARED pool + field isolation UAT.  
AC-CRM-RBAC is 🟡 (Variant A landed; field UAT open) and stays **out of Scaffold BE rollup**.  
AC-CRM-USERS is 🟡 (Users UI + provision landed; UAT open) and stays **out of Scaffold BE rollup**.  
AC-CRM-SEL / AC-CRM-WAR are 🟡 and **out of Scaffold BE rollup**.  
AC-CRM-INT / INBOX / TEL / TASK / PIPECFG / UNSORT / RPT / SCOPE / ACT / ENT / MERGE / CF / KPI / PAY / BOT / PWA are 🟡 **out of Scaffold BE rollup** (integrations + product P1/P2 wave — API/SCREEN landed, no negatives/Pilot yet).  
Do **not** flip any of these to Scaffold ✅ without PRD wording + negative path. Do not call this table «product readiness».

### Residual register

| AC | Residual | Severity | Status |
|----|----------|----------|--------|
| AC-CRM-WA | WhatsApp Business API live hook | External ⏸ | **Excluded from Scaffold BE rollup** (Wave 8; Hotel INT) |
| AC-CRM-TENANT | Live SHARED pool + field multi-org soak UAT | Out of BE rollup | Automated SHARED isolation + DEDICATED rebind tests; no live orch pool proof |
| AC-CRM-RBAC | Field UAT / SHOW | Out of BE rollup | SCREEN until signoff |

### Negative-path proof index

| Suite | AC |
|-------|----|
| `era-crm/__tests__/crm-pipe-negative.spec.ts` | AC-CRM-PIPE |
| `era-crm/__tests__/crm-party-negative.spec.ts` | AC-CRM-PARTY |
| `era-crm/__tests__/crm-rbac.spec.ts` | AC-CRM-RBAC |
| `era-crm/__tests__/crm-rbac-doors.spec.ts` | AC-CRM-RBAC |
| `era-crm/__tests__/crm-rbac-inventory.spec.ts` | AC-CRM-RBAC |
| `era-crm/__tests__/crm-rbac-role-name-grep.spec.ts` | AC-CRM-RBAC |
| `era-crm/__tests__/staff-provision.spec.ts` | AC-CRM-USERS |
| `era-crm/__tests__/integration/crm-shared-auth-tenant.integration.spec.ts` | AC-CRM-TENANT; AC-CRM-AUTH-UNIFIED |
| `era-crm/__tests__/crm-worker-shared-isolation.spec.ts` | AC-CRM-TENANT (SHARED org A fail / org B continues) |
| `era-crm/__tests__/crm-worker-tenant-bind.spec.ts` | AC-CRM-TENANT (DEDICATED rebind A→B; cleared bind throws) |
| `era-crm/__tests__/integration-workers-idle.spec.ts` | AC-CRM-TENANT (pool registry fail/empty idle) |
| `era-crm/__tests__/calendar-sync.service.spec.ts` | AC-CRM-TENANT / CRM-INT (calendar task sync ERROR vs ACTIVE) |
| `scripts/__tests__/check-nest-request-tenant.spec.mjs` (era-crm enforce) | AC-CRM-TENANT |
