| Suite | AC |
|-------|----|
| `era-orchestrator/apps/api/src/auth/cp-auth-negative.spec.ts` | AC-CP-AUTH |
| `era-orchestrator/apps/api/src/billing/cp-bill-negative.spec.ts` | AC-CP-BILL |
| `era-orchestrator/apps/api/src/billing/module-grace.service.spec.ts` | AC-CP-BILL (CP-GRACE-01 deepen; late-month / trial skip) |
| `era-orchestrator/apps/api/src/channels/cp-channels-negative.spec.ts` | AC-CP-CHANNELS (acceptor-only; missing row; OWN self REVENUE; PARENT no self; ACCEPTOR survives; finance suspend drops PLATFORM revenue; OPS_HANDOFF wholesale→retail) |
| `packages/satellite-kit/src/integration/satellite-channels.test.ts` | AC-CP-CHANNELS (`assertRevenueEventForPublish` unknown skip / money fail-closed) |
| `era-orchestrator/apps/api/src/billing/billing-satellite-notify.spec.ts` | AC-CP-CHANNELS (module-change best-effort channel sync) |
| `reports/platform-channels-harden-signoff.md` | AC-CP-CHANNELS lab evidence (human UAT still open) |
| `era-orchestrator/apps/api/src/structure/cp-structure-negative.spec.ts` | AC-CP-HOME / Structure (owner/member/foreign outlet) |
| `era-orchestrator/apps/api/src/platform/workforce/workforce-fnb-staff-outlet-internal.http-guard.spec.ts` | CP-WF-FNB-OUTLET-01 / FNB-WEB-PR1A orch internal (global JwtAuthGuard + service token; not Scaffold ✅) |
| `era-orchestrator/scripts/check-api-app-module-graph.mjs` | CP-STRUCTURE-01 / orch CI (compiled AppModule boot; cycle guard; not Scaffold ✅) |
| `era-orchestrator/apps/api/src/structure/structure-internal.http-guard.spec.ts` | CP-STRUCTURE-01 internal structure service-token routing (sync-fnb + upsert; not Scaffold ✅) |
| `era-orchestrator/apps/api/src/common/auth/service-auth.discovery.spec.ts` | ORCH-SERVICE-AUTH-01 / internal S2S route matrix (`@ServiceAuth`; missing/wrong token; user JWT on quota; not Scaffold ✅) |
| `era-orchestrator/apps/api/src/platform/workforce/licensing-seats.http-guard.spec.ts` | ORCH-SERVICE-AUTH-01 `licensingSeatCheck` + hotel licensing client path (not Scaffold ✅) |
| `era-orchestrator/apps/api/src/quota/quota-billing.integration.spec.ts` | ORCH-SERVICE-AUTH-01 / quota billing writer (HARD_BLOCK + usage row count; not Scaffold ✅) |
| `era-orchestrator/scripts/quota-assert-preflight.ts` | ORCH-SERVICE-AUTH-01 read-only org billing risk scan before quota go-live (not Scaffold ✅) |
| `era-orchestrator/apps/api/src/comms/comms-negative.spec.ts` | AC-CP-HOME / Comms (empty recipients 400; cross-org recipient 403; non-participant 403) |
| `era-orchestrator/apps/api/src/admin/cp-cfg-negative.spec.ts` | AC-CP-CFG (folklore omit; self `publicBaseUrl` ≠ orch public) |
| `era-orchestrator/apps/api/src/billing/billing-toggle-tier.spec.ts` | AC-CP-BILL (TIER_3 toggle allowed; fnb_* pass-through) |
| `era-orchestrator/apps/api/src/billing/billing-satellite-notify.spec.ts` | AC-CP-BILL (Sync after module change; fail → synced false) |
| `era-fnb-pos/__tests__/fnb-buffet-planner.spec.ts` | AC-CP-BILL / F&B (CP-first submodule; partial snapshot → local) |
| `packages/satellite-kit/src/tenancy/desired-state-pull.test.ts` | AC-CP-CFG adjacent (pull `onSharedOrgSnapshot`) |
| `era-orchestrator/apps/api/src/billing/pricing-catalog-canon.spec.ts` | AC-CP-BILL (catalog XOR / Resort 188.70) |
| `era-orchestrator/apps/api/src/entitlements/entitlements.service.spec.ts` | AC-CP-BILL (SOFT/HARD matrix 402) |
| `era-orchestrator/apps/api/src/admin/admin-billing.coverage.spec.ts` | AC-CP-BILL (covered until: past date 400, lifts block) |
| `packages/satellite-kit/src/billing/satellite-billing-gate.test.ts` | AC-CP-BILL (satellite gate 402 / 503 fail-closed writes) |
| `era-orchestrator/apps/api/src/mdm/cp-mdm-negative.spec.ts` | AC-CP-MDM |
| `era-orchestrator/apps/api/src/platform/workforce/cp-wf-negative.spec.ts` | AC-CP-WF |
| `era-orchestrator/apps/api/src/platform/workforce/workforce-manual-grant.service.spec.ts` | AC-CP-WF (duplicate grant 409; `revoked=false` stays false) |
| `era-orchestrator/apps/api/src/platform/workforce/workforce-provision.reprovision.spec.ts` | AC-CP-WF (satellite uncheck revokes linked + orphan grants; heal; MANUAL_GRANT emits last) |
| `era-orchestrator/apps/api/src/platform/workforce/workforce-reporting.resolve.spec.ts` | AC-CP-WF-JOB (lineManager / chain / matrix / skip-self) |
| `era-orchestrator/apps/api/src/platform/workforce/workforce-reporting.assignees.spec.ts` | AC-CP-WF-JOB (step kind assignees) |
| `era-orchestrator/apps/api/src/platform/workforce/workforce-jobs.service.spec.ts` | AC-CP-WF-JOB (`GRADE_IN_USE`; org-chart nodes) |
| `era-orchestrator/apps/api/src/platform/workforce/workforce-positions.service.spec.ts` | AC-CP-WF-JOB (parent cycle / self-parent) |
| `era-orchestrator/apps/api/src/platform/workforce/workforce-employments.reporting.spec.ts` | AC-CP-WF-JOB (self-manager) |
| `era-orchestrator/apps/api/src/organization/organization-profile.service.spec.ts` | AC-CP-ORG-PROFILE (duplicate primary; +994; DEPARTMENT inherit / own phone) |
| `packages/satellite-kit/src/organization/org-profile.test.ts` | AC-CP-ORG-PROFILE (print keys + outlet overlay) |
| `era-orchestrator/scripts/lib/org-profile-backfill.spec.ts` | AC-CP-ORG-PROFILE (Finance→orch fill helpers; skip data-URL logo; no overwrite) |
| `era-finance-core/apps/api/src/control-plane/org-profile-bankline.publisher.spec.ts` | AC-CP-ORG-PROFILE (primary bank → orch `bankLine` format) |
| `era-fnb-pos/__tests__/org-print-contacts.spec.ts`, `era-retail-pos/__tests__/org-print-contacts.spec.ts` | AC-CP-ORG-PROFILE (Outlet contact overlay mapper) |
| `era-orchestrator/apps/api/src/admin/cp-sa-negative.spec.ts` | AC-CP-SA |
| `era-orchestrator/apps/api/src/platform/catalog/cp-int-negative.spec.ts` | AC-CP-INT |
| `era-orchestrator/apps/api/src/admin/cp-bind-negative.spec.ts` | AC-CP-BIND |
| `era-orchestrator/apps/api/src/admin/cp-cfg-negative.spec.ts` | AC-CP-CFG |
| `era-orchestrator/apps/api/src/placement/placement-job.service.spec.ts` (recipe/composeYaml, freeze, autopilot→DONE, SHARED↔ONPREM, fail-closed export + empty OrgFullSliceV2 modelOrder) | AC-CP-TOPO (still 🟡) |
| `packages/satellite-kit` `full-org-slice.test.ts` (checksum + empty modelOrder) | AC-CP-TOPO (still 🟡) |
