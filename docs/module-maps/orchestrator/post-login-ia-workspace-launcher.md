## Post-login IA (workspace launcher)

Left-nav tree (`components/layout/orch-sidebar.tsx`): Workspace → Organization (organizations, org profile, **Structure**, Comms Hub stub, holdings, team) → Workforce → Resources → Settings → Platform admin link (**external** `platform.era-365.online`, not in-app `/super-admin`).

| Route | File | Notes |
|-------|------|-------|
| `/` | `app/page.tsx` | Guest marketing hub (no app shell); authed → `/workspace` |
| `/organizations` | `app/organizations/page.tsx` | Org hub; `CreateOrganizationModal`; company-less onboarding gate auto-opens create modal; lists pending invites with Accept; link to `/holdings` |
| `/holdings` | `app/holdings/page.tsx` | Holding SoT: create, attach/detach orgs, report-access members; API `v1/holdings/*` |
| `/workspace` | `app/workspace/page.tsx` | Control Home: Platform apps strip + structure summary counts + Systems tiles (Open / Modules / Settings). `POST connect-satellite`, `POST billing/toggle-module` (+ 7d SKU grace). Home org via `POST /auth/home-organization` |
| `/workspace/structure` | `app/workspace/structure/page.tsx` | Owner hierarchical Org → Dept → System → Outlet; **Add department**; dept `switch-organization`; CatalogField sat select; outlet CRUD; sat/outlet suspend; Open sat SSO. APIs `GET/POST/PATCH/DELETE /v1/structure/*` (CP billing registration; **F&B** ops materialize **CP→sat** on outlet save + internal `sync-fnb`) |
| `/workspace/comms-hub` | `app/workspace/comms-hub/page.tsx` | Comms Hub org inbox (CP-COMMS-01): server threads + multi-recipient compose + reply; not FOLIO/REVENUE channels |
| `/workspace/documents` | `app/workspace/documents/{layout,page}.tsx` + `tasks` / `routes` / `archive` / `[id]` | Document register (CP-DOC-01): `PlatformAppsShell` via layout; drafts, filters, card, tasks, route templates, archive tree |
| `/industry/[vertical]` | `app/industry/[vertical]/page.tsx` | SSO launch via registry `GET /v1/satellites/launch-url` then ticket; env fallback; not entitled → pricing link |
| `/settings` | `app/settings/page.tsx` | Settings hub |
| `/settings/team` | `app/settings/team/page.tsx` | Invites, access requests, transfer ownership, deactivate/restore, deactivated list, member history. Invite and restore role lists hide `OWNER` and roles cloned from `OWNER` |
| `/settings/access` | `app/settings/access/page.tsx` | CP Variant A matrix — `GET/PATCH /platform/v1/access/roles`, catalog, clone/delete, `POST …/session/refresh-permissions`; ADR cp-domain-permissions |
| `/settings/subscription` | `app/settings/subscription/page.tsx` | Plan + modules + billing constructor (checkout/bundles/premium). Card «F&B edition» (`components/settings/fnb-edition-card.tsx`): `GET /v1/fnb/edition`, `POST /v1/fnb/edition/upgrade` (owner, ERA Kafe → full F&B, no new price line, re-runs Sync) |
| `/settings/invoices` | `app/settings/invoices/page.tsx` | Platform subscription invoices + PDF |
| `/settings/orders` | `app/settings/orders/page.tsx` | Payment orders registry |
| `/super-admin/**` | `app/super-admin/**` | **Cutover:** redirects to `platform.era-365.online` short paths (`next.config` + layout). Do not add new SA UI here |
