# CRM — Sprint / Wave Index

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)  
**Readiness:** [`Crm-Product-Readiness-Matrix.md`](./Crm-Product-Readiness-Matrix.md)  
**AC Matrix:** [`Crm-Implementation-Matrix.md`](./Crm-Implementation-Matrix.md)

**CRM tenant PR7 r5 closeout (2026-12-30 @`a371fe5e5` / [#261](https://github.com/china630/era-365/pull/261)):** Calendar sync preserves `ERROR` on task/partial failure; no-task tick skips connection update; `calendar-sync.service.spec.ts` **4**; jest **306**; acceptance refresh. AC-CRM-TENANT 🟡. Gate/Pilot/`crm.yaml` unchanged. `check:acceptance` + `:strict`. `era-readiness-matrix` N/A.

**CRM tenant PR7 r4 closeout (2026-12-30 @`5f679a750` / [#261](https://github.com/china630/era-365/pull/261)):** Remove worker org-list cache; pool once per tick; DEDICATED rebind test **2**; sanitized `lastError`; jest **302**; `tsc`/`build`; acceptance docs refresh. Isolation retained. AC-CRM-TENANT stays 🟡. Gate/Pilot/`crm.yaml` unchanged. `check:acceptance` + `:strict`. `era-readiness-matrix` N/A.

**CRM tenant PR7 worker isolation (2026-12-30 @`1e8975d5d` / [#261](https://github.com/china630/era-365/pull/261)):** SHARED per-org try/catch (inbound/outbox/email/oauth); connection secret errors; isolation spec **6** + idle **5**; acceptance closeout. AC-CRM-TENANT stays 🟡. No Gate/Pilot/`crm.yaml` sell change. `era-readiness-matrix` N/A.

**CRM tenant PR7 NO-GO fix (2026-12-30 @`05d91bd04` / [#261](https://github.com/china630/era-365/pull/261)):** Build + orch-pool workers + nest worker scan + challenge restore; Postgres **7**; COVERAGE/IM/PRM closeout. AC-* stay 🟡. Gate/Pilot/`crm.yaml` unchanged. `era-readiness-matrix` N/A.

**CRM tenant PR7 review (2026-12-30 @`752cce28a` / [#261](https://github.com/china630/era-365/pull/261)):** Review fixes (auth cookie catalog, ICS/hook routing, SHARED per-org workers, `crm-integration.yml`, Postgres **6** + idle **5**); merged master; acceptance docs refresh. AC-CRM-TENANT / AC-CRM-AUTH-UNIFIED stay 🟡. No Scaffold ✅ / Gate / Pilot / `crm.yaml` sell change. `era-readiness-matrix` N/A.

**CRM tenant PR7 (2026-12-30 / [#261](https://github.com/china630/era-365/pull/261)):** Nest per-request `organizationId` bind (auth, generated, integrations, workers); Postgres two-org integration; `CRM-TENANT-01` + `UNIFIED-AUTH-01` COVERAGE. AC-CRM-TENANT / AC-CRM-AUTH-UNIFIED stay 🟡. No Scaffold ✅ / Gate / Pilot / `crm.yaml` sell change. `era-readiness-matrix` N/A.

**Unified staff auth PR #227 audit (2026-12-26):** `UNIFIED-AUTH-01` API deepen; AC-*-AUTH-UNIFIED 🟡 ([Industry IM](./Industry-Unified-Auth-Implementation-Matrix.md)). No Scaffold ✅ / SHOW. Gate/Pilot/edition yaml unchanged. `era-readiness-matrix` N/A.

Header honesty = **Product Readiness** rollup (not «all ✅»).  
Current rollup: Gate ✅ (scaffold only) · BE ✅ · UI 🟡 · Sell: do not claim GA — pilot open  
**BE honesty (Wave 8):** Scaffold BE ✅ with AC-CRM-WA **excluded from rollup** (vendor External ⏸; stays Scaffold 🟡). TENANT still out.

---

## Wave board

| Wave | Gate | AC rollup (from Matrix) | Pilot-ready | Notes / log |
|------|------|-------------------------|-------------|-------------|
| W0 baseline | gate[x] | 🟡 | [ ] | reports/crm-stage-W0-signoff.md scaffold-gate-pass |
| Green-BE W3 | gate[x] | 🟡 | [ ] | PIPE+PARTY Scaffold ✅; WA External kept BE 🟡 |
| Green-BE W8 | gate[x] | ✅ | [ ] | WA excl. from BE rollup (Hotel INT); TENANT still out |
| W1 honesty | gate[ ] | ✅ | [ ] | Close P0 residuals; UAT lab signoff |

## Backlog

| ID | Item | Status | Proof |
|----|------|--------|-------|
| S-1 | Stage-gate script green + signoff | [~] | `scripts/run-crm-stage-gate.mjs` |
| S-2 | Pilot lab UAT-SMOKE signed | [ ] | `era-crm/doc/UAT-SMOKE.md` |
| S-3 | Field / customer sign-off | [ ] | — |
| S-RBAC | CRM RBAC Variant A + custom roles | [~] | AC-CRM-RBAC 🟡; `/admin/access` clone + assign; system seed; UAT open — not Pilot |
| S-4 | Green Scaffold BE Wave 8 (WA excl.) | [x] | IM + PRM; WA stays 🟡 External |
| S-SEL-WAR-UI | Selections + warranty ModalShell product forms | [x] | CRM-SEL/WAR playbook SCREEN; AC 🟡 out of BE rollup; UAT open — not SHOW / Pilot / ga |
| S-INT-WAVE | Integrations kit + hygiene (ADR `docs/adr/crm/` + TZ) | [~] | vendor-06 W0–W7 + second-pass (recording apply, duplicate ACK, extensions i18n); API/SCREEN; MSM/Collabo/Apple blocked; Meta sandbox + keys UAT open; AC 🟡; not SHOW / Pilot / ga; sell unchanged |
| S-USERS-UI | Staff users + provision + ops UI deepen | [~] | CRM-USERS-01 SCREEN; AC-CRM-USERS 🟡 out of BE rollup; demo seed; kanban/empty CTA; UAT open — not SHOW / Pilot / ga; `crm.yaml` untouched; sell unchanged |
| S-UI-DEEPEN | CRM UI deepen W0–W6 (Class-A lists, pipeline CatalogField, inbox/access/reports/merge) | [~] | Stay SCREEN; second-pass toast/RBAC/i18n hygiene; UAT open — not SHOW / Pilot / ga; sell/`mvp` unchanged |
| S-AI-CRM | CRM `llm_assist` guardrails + agent memory (CRM-AI-01 / E12) | [~] | PR #6/#228 + PR #7/#229 enforce `draft_only`; merge master #227 (`051b9663f`) — auth + enforce coexist; jest **291**; AC-CRM-AI-GUARD 🟡 out of BE rollup; HEADLESS — not SHOW / Pilot / ga; sell/`crm.yaml` unchanged |

Markers: `[ ]` · `[~]` · `[x]` · `[blocked]` · Gate: `gate[x]`
