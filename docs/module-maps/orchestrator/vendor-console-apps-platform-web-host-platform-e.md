## Vendor console (`apps/platform-web`, host `platform.era-365.online`, local `:3001`)

Canonical SuperAdmin UI. Session keys `era_platform_*` (not shared with `app`). Login allows `isSuperAdmin` only. Legacy `app` `/super-admin/*` bookmarks redirect here.

| Route | File | Notes |
|-------|------|-------|
| `/login` | `apps/platform-web/app/login/page.tsx` | Operator-only; `showAccountLinks={false}` |
| `/` | `apps/platform-web/app/(console)/page.tsx` | → `/billing/pricing` |
| `/billing/**` | `apps/platform-web/app/(console)/billing/**` | Pricing, addons, quotas, packages, trial-allowlist, settings |
| `/orgs`, `/orgs/[orgId]`, `…/structure`, `…/subscription`, `…/modules`, `…/connections`, `…/payments`, `…/access`, `…/channels`, `…/cutover`, `…/placement` | `apps/platform-web/app/(console)/orgs/**` + `components/orgs/{org-tab-frame,org-section-card,org-list-row}` | Org shell: shared tab chrome (`OrgTabFrame` / section / list-row, channels-style). Card read-only overview; structure mode/depts; license; modules; app URLs + Sync; payments/KKM; access keys; channels; Elektraweb cutover (hotel/clinic); placement Start→DONE. Payment methods `GET/POST/PUT/DELETE /v1/admin/orgs/:orgId/payment-methods`. Fiscal devices `GET/POST/PUT/DELETE /v1/admin/orgs/:orgId/fiscal-devices`; Omnitech secrets are `apiUsername` + `apiPassword` and `endpoint` (API v2 URL). Access `GET/PUT/POST /v1/admin/orgs/:orgId/access` |
| `/mdm`, `/mdm/companies`, `/mdm/persons`, `/mdm/persons/dedup` | `apps/platform-web/app/(console)/mdm/**` | MDM overview, directories, suspected-person queue |
| `/maintenance` | `apps/platform-web/app/(console)/maintenance/page.tsx` | Edge maintenance toggles (`GET/POST /v1/admin/maintenance`), bypass cookie (`POST …/bypass-cookie`); ADR `era-edge-maintenance-mode` |
| `/reference`, `/early-access`, `/referrals`, `/landing`, `/site-catalog`, `/pseo`, `/security`, `/support`, `/vendors/channex` | matching `app/(console)/*` | Landing hub cards; **Site catalog** pick-from-system overlay on deployed `satellites`/`pricing_modules` + industries + `site.*` settings (no invent SKUs). Content JSON sync is API startup and `POST /v1/admin/site-catalog/sync-content`, not a public GET. **`/pseo`** lists/edits/publishes `site_pseo_pages` (`GET/PATCH /v1/admin/pseo`, ADR `public-site-pseo-engine`). `/support` is the omnichannel inbox, bug/feature tracker, and hourly reports (ADR `docs/adr/cp-ai-support-center.md`) |
