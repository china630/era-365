| AC | Residual | Severity | Status |
|----|----------|----------|--------|
| AC-CP-SECRETS | No PRD AC sentence; no HTTP 403 suite; production cutover is field-intent; UAT-SMOKE for `/settings/secrets` unsigned | Code | Out of BE rollup (🟡) |
| AC-CP-MAINT | No PRD AC sentence; idle comment-only overlay + Traefik v2.10.7 host-routing CI; droplet force-recreate + tenant bypass UAT unsigned; UAT-SMOKE `/maintenance` unsigned | Code | Out of BE rollup (🟡) |
| AC-CP-SUPPORT | No PRD AC sentence; live WhatsApp/Telegram send still mock; UAT-SMOKE for `/support` and the launcher unsigned | Code | Out of BE rollup (🟡) |
| AC-PLAT-AI-GUARD | CRM PR #7 landed (`enforce` + `draft_only`); CRM `auto_send` still owner decision; Presidio/classifier/judge infra open; no PRD AC sentence | Code | Out of BE rollup (🟡); `crm-guardrails*.spec.ts` + library jest + support specs |
| AC-PLAT-AI-MEMORY | Support/CRM memory read wiring open; prod Postgres pgvector image with DevOps; no PRD AC sentence | Code | Out of BE rollup (🟡); `packages/ai-agent-memory` jest + migration `20261226153000_agent_memory_pgvector` |
| AC-CP-AUTH | UAT RBAC lab signoff + launch-url SHIPPED | Code | Out of Scaffold ✅ (Pilot) |
| AC-CP-RBAC | Field UAT matrix (Finance Wave 5 grant consume landed — AC-FIN-RBAC) | Code | Out of BE rollup (🟡 SCREEN) |
| AC-CP-BILL | Field / owner billing UAT signoff; UAT-SMOKE UI for satellite HARD_BLOCK banner + 402 and super-admin "covered until"; TIER_3 Buffet toggle **without** manual Sync (E-C.7 + FB-5) — `synced` + F&B CP-first gate | Code | Out of Scaffold ✅ (Pilot) |
| AC-CP-MDM | UAT MDM depth / companies UI | Code | Out of Scaffold ✅ (Pilot) |
| AC-CP-WF | UAT-SMOKE workforce screens | Code | Out of Scaffold ✅ (Pilot) |
| AC-CP-WF-JOB | UAT-SMOKE job-architecture / org-chart / reporting managers / grade-rank routes | Code | Out of BE rollup; API+SCREEN 2026-10-30; not Scaffold ✅ |
| AC-CP-ORG-PROFILE | UAT-SMOKE OrgOwner profile + satellite print prefer CP; dual-edit cutover + F&B/Retail chrome | Code | Out of BE rollup; API+SCREEN 2026-10-27; Track A/C 2026-10-28; not Scaffold ✅ |
| AC-CP-SA | UAT-SMOKE-PLATFORM lab signoff | Code | Out of Scaffold ✅ (Pilot) |
| AC-CP-SA | Reference settings screen UAT (`/super-admin/reference` + `platform…/reference`) | Code | Same SuperAdmin guard; no separate negative spec; not SHIPPED |
| AC-CP-SA | Vendor console host cutover (`CP-SA-CONSOLE-01`) | Code | **2026-11-03:** app redirects to platform landed; UAT-SMOKE / SHOW still open (not SHIPPED) |
| AC-CP-BILL | SKU grace + structured lines + operator Finance bridge (CP-GRACE/BILL-LINES/OP-FIN) | Code | Grace unit specs; owner invoice Org→Sat→Outlet tree landed; live operator AR still open; not new Scaffold row |
| AC-CP-HOME | Control Home + Structure + Comms inbox (CP-HOME/STRUCTURE/OUTLET/COMMS) | Code | **Out of BE rollup as separate AC** — API+SCREEN; `cp-structure-negative.spec.ts` + `comms-negative.spec.ts` (empty recipients 400; cross-org 403); Comms persist+notify + IN_APP bell scoped to JWT user 2026-11-06; stand `comms_*` migrated (orch image next ship); structure lab [`reports/platform-structure-owner-ux-signoff.md`](../../../reports/platform-structure-owner-ux-signoff.md); Comms UAT open → not Scaffold ✅ / not SHIPPED |
| AC-CP-CHANNELS | UAT-SMOKE SA Channels + `/admin/links` + bridge off on hotel | Code | Out of BE rollup; AC 🟡; not Scaffold ✅ |
| AC-CP-PAY-METHODS | Negative suite (disabled/unknown code refuse; PARENT inherit; Finance 410) + UAT org-hub CRUD + satellite desk pick | Code | Out of BE rollup; AC 🟡; COVERAGE API; not Scaffold ✅ |
| AC-CP-SITE | Negative suite (unknown commercial key 400; HIDDEN not in public catalog; invent-SKU refuse; edge/preset HIDDEN honesty; draft content not public; pSEO DRAFT/ARCHIVED 404; unauthenticated `/v1/admin/pseo` refused) + UAT SuperAdmin `/site-catalog` and `/pseo` + public mega-menu 7 groups + product/industry/calc v4.1 + `/{locale}/compare\|integrations\|use-cases` (`doc/UAT-SITE-V4.md`) | Code | Out of BE rollup; AC 🟡; COVERAGE API / UI SCREEN; Stage 1 catalog 13×20 + CP-SITE-03 wave-1 ~276 pages; not Scaffold ✅ / not SHIPPED |
| AC-CP-INT | Integration audit residual shrink (ongoing) | Code | Gate G1 + negative suite |
| AC-CP-BIND | UAT bind smoke / field isolation | Code | Out of Scaffold ✅ (Pilot) |
| AC-CP-CFG | UAT runtime-config signoff | Code | Out of Scaffold ✅ (Pilot) |
| AC-CP-TOPO | Live slice dump + host apply + field migrate UAT (pool ops = later sell) | Code | code Start→DONE + hash/disk + OrgFullSliceV2 hotel/clinic; residual = field UAT + blob copy + other sat full-org routes |
