<!-- moved from era-crm/.cursor/rules/era-crm-module-map.mdc on 2026-12-06; body preserved, links normalized -->




# CRM module map



| Domain | API prefix | Notes |

|--------|------------|-------|

| Auth / SSO | `app/api/auth/` | login, me, SSO |

| Leads | `app/api/leads/` | CRUD, stage, score, convert, assign, follow-up |

| Lead detail | `app/leads/[id]/` | party card UI (v3.0); Selections + Warranty sections |
| Selections / warranty (CRM-SEL / CRM-WAR) | `POST/PATCH /api/selection-packages/:id`, `POST /api/leads/:id/warranty-cases`, `PATCH /api/warranty-cases/:id` | nest `selections_warranty`; seed SelectionPackage on convert won; lead detail ModalShell add warranty / add selection item; CatalogField statuses; empty states |

| Import | `app/api/leads/import/` | CSV/XLSX bulk (v3.0) |

| Pipeline | `app/api/pipeline/rules` | automation rules |

| Visits | `app/api/visits/` | field visits |

| Inbox | `/api/conversations`, `/inbox` | Bidirectional chat (not legacy InboxThread stub) |

| Users | `app/api/users/` | team |

| MDM | `app/api/mdm/voen-lookup`, `person-lookup` | VÖEN + FIN (v3.0) |

| Events | `events/dispatch` | orchestrator |

| Internal | `GET/POST /api/internal/v1/organization/bind`, `GET/POST /api/internal/v1/runtime-config` | Orch Sync bind + desired-state config; `instrumentation` boot |

| Admin import UI | `app/admin/import/` | SatAdmin upload (v3.0) |
| Integration channels | `/admin/links`, `GET/PATCH /api/admin/links` | CP-CHANNELS-01 SatAdmin peer channels + money mode |
| External integrations (CRM-INT-01) | `/admin/integrations`, `/api/integrations/*`, hooks `/api/integrations/hooks/:provider/:publicId` (+ `/*` subPath) | Vendor connectors; ADR `docs/adr/crm/01-integrations-architecture.md` + `06-vendor-public-api-reference.md` — not peer `/admin/links` |
| Conversations / inbox | `/api/conversations`, `/inbox` | Bidirectional messages (CRM-INBOX-01); replaces InboxThread stub |
| Calls | `/api/calls`, `POST /api/calls/originate`, `GET /api/realtime/calls` (SSE RINGING) | Telephony CRM-TEL-01; toast in CrmOpsShell |
| Tasks / activity / reports | `/api/tasks`, home today/overdue, lead timeline, `/reports` (dwell + first response) | CRM-TASK-01 / CRM-ACT-01 / CRM-RPT-01 |
| Pipelines admin (P0-5) | `/admin/pipelines`, `/api/pipelines*`, `PATCH …/stages/:id`, `POST /api/pipelines/templates/:vertical` | Configurable Pipeline + PipelineStage CRUD; board/detail use `stageId`; Digital Pipeline lite on stage enter |
| Meta OAuth refresh (T-I12) | `POST /api/integrations/connections/:id/oauth/refresh` | Long-lived token re-exchange |
| Unsorted inbound (CRM-UNSORT-01) | `/unsorted`, `/api/unsorted`, `/api/unsorted/:id/accept|link|reject` | Accept / Link / Reject; list excludes unsorted by default |
| Convert side effects (P1-8) | `/admin/settings`, `GET/PATCH /api/admin/convert-settings` | `CrmOrgSettings.convertSideEffectsJson` drives convert |
| Contact / Company (CRM-ENT-01) | `GET/POST /api/companies`, `GET/POST /api/contacts`, `/parties` | Nest `integrations-routes` + OpsUI; MDM/Finance remain legal SoR |
| Lead merge (CRM-MERGE-01) | `POST /api/leads/merge` | Rebind Visit/Activity/Conversation/Call/Task; delete duplicate |
| Custom fields / tags (CRM-CF-01) | `/admin/custom-fields`, `/api/custom-fields`, `/api/tags`, `PATCH /api/leads/:id/custom`, `GET/POST/DELETE /api/leads/:id/tags` | CustomFieldDef admin + lead values/tags |
| Sales goals (CRM-KPI-01) | `GET/POST /api/sales-goals`, `GET /api/sales-goals/:id/fact` | Plan-fact lite |
| Payment status E5 (CRM-PAY-01) | `GET/PATCH /api/leads/:id/payment`, lead card | Display only; PSP orch/Finance |
| Bot lite (CRM-BOT-01) | PipelineRule `actionJson.autoReply` | MESSAGE_IN → outbox; no visual builder |
| LLM assist + guardrails (CRM-AI-01 / E12) | `POST /api/conversations/:id/ai/draft`, `GET/PATCH /api/admin/ai-policy`, `src/lib/ai/*`, `conversation-scope.ts` | `@era/ai-guardrails` default **`enforce`** + **`draft_only`** (PR #7); env/org patch → `shadow`/`off`; scoped draft/patch/messages; `@era/ai-agent-memory` episodic; ADR [ai-guardrails-shared](../adr/ai-guardrails-shared.md) |
| PWA (CRM-PWA-01) | `/manifest.webmanifest`, `/sw.js` | Field installable shell |

| Access matrix (CRM-RBAC-01) | `app/api/admin/roles`, `admin/roles/[code]`, `admin/roles/[code]/permissions`, `api/internal/v1/workforce/roles`, `admin/users`, `auth/session/refresh-permissions`, `auth/logout`; page `/admin/access` | `Role` (`isSystem`, `cloneFromCode`, `permissionCatalogVersion`), `SatelliteAuditLog`; catalog `src/lib/auth/permissions.ts`; page map `page-route-permissions.ts`; API map `api-route-permissions.ts` |
| Staff users (local + provision) | `GET/POST /api/admin/users`, `PATCH /api/admin/users/:id`, page `/admin/users`; `POST /api/integration/staff-provision` | Hotel/Clinic parity: create/edit local login (bots/agents); Orch workforce provision + deactivate; `User.cpEmploymentId` / `globalPersonId` / `positionTitle` |

**RBAC Variant A (CRM-RBAC-01):** `getSatelliteSession()` also builds `permissions` from the role row and checks the stamped API path against `api-route-permissions.ts` (unlisted → 403). `/api/leads` and `/api/leads/[id]` assert `api:leads.read` / `api:leads.write` per method. Pages: middleware `authorizePage` + `page-route-permissions.ts`. A new staff route or page needs a catalog row in the same change. ADR `docs/adr/crm/crm-domain-permissions-and-rbac.md`. CRM ADR index: `docs/adr/crm/README.md`.

**Tenancy (CP-TENANT-01 / wave PR7):** `organizationId` on tenant/ops models + kit Prisma extension + `requireSatelliteModule("industry_crm")`. Nest edge: `nest/bridge.ts` (`withCrmStaffHttp`, `withCrmPublicHttp`, `withCrmOptionalStaffHttp`, `runWithCrmTenant`, `enterCrmStaff`) on login/bridge, generated controllers, integrations kit routes. Workers use `listCronOrganizationIds` + `fetchPoolOrganizationIdsFromOrch({ satelliteKey: "industry_crm" })` per org `runWithSatelliteTenant` (no process bind, no DB org discovery). CI `scripts/nest-request-tenant/era-crm.json` **enforce**. Postgres: `__tests__/integration/crm-shared-auth-tenant.integration.spec.ts` (AC-CRM-TENANT 🟡 — not live SHARED pool).

**Integration workers (Nest only):** `startInboundWorkerLoop`, `startOutboxWorkerLoop`, `startEmailPollerLoop`, `startOauthRenewLoop` in `nest/main.ts` after `onSatelliteBoot`. **DEDICATED / ONPREM:** poll when process org is bound and `CRM_INTEGRATIONS_KEK` is loaded; org-level errors propagate. **SHARED:** process bind stays cleared; each tick resolves the orchestrator pool list **once** (no cross-tick cache) and passes it into worker batches; per-org `runWithSatelliteTenant` with **isolated** try/catch (one org failure does not skip siblings); empty/failed registry → accurate `[crm-workers]` idle message. **DEDICATED:** `resolveSatelliteOrganizationId` on every worker resolution (runtime rebind safe). Per-connection secret/config/routing failures store fixed `lastError` strings. Email poll clears `ERROR` → `ACTIVE` after a successful mailbox pass. Calendar task sync clears `ERROR` only when every open task upsert succeeds (partial failures keep `ERROR` but keep routing IDs); no open tasks → connection row untouched (preserves OAuth renew errors from the same tick). `prismaRouting` is for public hook `publicId` / ICS token lookup only. ADR `docs/adr/crm/01-integrations-architecture.md`.

## Platform billing status

`GET /api/platform/billing-status` — `app/api/platform/billing-status/route.ts` re-exports `@era/satellite-kit/billing/status-route` (banner in `EraAppRouteShell`). Staff calls the orchestrator denies (SOFT_BLOCK export, HARD_BLOCK write) get 402 from kit `readSatelliteStaffSession`; `handleRouteError` returns `{ error, code, billingStatus }`. ADR `docs/adr/billing-enforcement-satellites.md`.
