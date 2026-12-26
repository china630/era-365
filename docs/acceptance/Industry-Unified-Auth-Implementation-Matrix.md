# Industry satellites — unified staff auth (Implementation / AC)

**Canon:** [ERA-Acceptance-Standard](../products/ERA-Acceptance-Standard.md) · [ADR unified-auth-and-sessions](../adr/unified-auth-and-sessions.md)  
**Coverage:** `UNIFIED-AUTH-01` per satellite (`docs/coverage/<satellite>.md`) · cross-cutting [PLATFORM-AUTH-UNIFIED](../coverage/shared.md#unified-staff-auth-cross-cutting)  
**Product readiness:** [Industry-Unified-Auth-Product-Readiness.md](./Industry-Unified-Auth-Product-Readiness.md)  
**Proof (shared):** `e2e/unified-auth/satellite-staff-session.spec.mjs`; `packages/satellite-kit` `unified-auth-session-guards.test.ts`, `satellite-staff-refresh-handler.test.ts`, `front-proxy-staff-auth.test.ts`

**Closeout (2026-12-26 unified-auth PR5 / PR #230 `9f455e3b7`):** Eleven staff shells wire header support through same-origin BFF (`/api/support` or Finance `/cp`); kit `verifyStaffAccessSession` + `readSatelliteStaffSession`; server `satelliteKey` on conversation create (`finance_core` on Finance `/cp`). Negatives extended in `support-bff-staff-regression.test.ts` (buyer JWT, stale `sessionVersion`, client satellite strip). **`e2e/unified-auth/support-session.spec.mjs`**. Each AC-*-AUTH-UNIFIED stays **🟡** (no PRD field sentence for support chat; multi-org UAT-SMOKE still open). Gate / Pilot / `*.yaml` **unchanged**. `era-readiness-matrix` N/A.

**Closeout (2026-12-26 PR #227 audit + re-audit `efb227011`):** Cookie name chain (`STAFF_SESSION_SERVICE_KEY` → `era_<service>_session` / `_refresh`) across BFF, Next middleware, Nest guards, session loaders; BFF `GET /api/auth/session` verifies access JWT (not decode-only); `controlPlaneUserId OR id` + `sessionVersion` in all ten **session loaders** and in **`/api/auth/me`** (+ F&B/Bank **`refresh-permissions`**) user/profile lookups; Next **`instrumentation*`** imports `sat-bff-config` so Server Components resolve per-service cookies (not `era_session` fallback); kit **`auth/cookie-header`** keeps Nest off clinic/Next boot path (geometry); Nest default ports 13201–13210 per `ECOSYSTEM_URLS.md`; `/api/auth/me` and `switch-organization` stay on Nest (front-proxy); refresh reads `req.headers.cookie` without `cookie-parser`; rejects `typ: refresh` as access; Express `maxAge` ms; logout BFF clears cookies with full attrs. Merged `origin/master` (`7bf70262c`). **E2e gates (`f7e693085`):** `e2e/shell-parity` + `e2e/ui-geometry` session cookies use `era_<service>_session` — fixture alignment only. **No new Scaffold ✅** on any row below — negatives are unit/e2e only; multi-org / holding UAT-SMOKE still open. Each AC stays **🟡** and **out of** that product’s Scaffold BE rollup. Gate / Pilot / per-product `*.yaml` sell claims **unchanged**. `era-readiness-matrix` N/A.

| AC ID | Product | Intent | Scaffold | Pilot-ready | Notes / COVERAGE |
|-------|---------|--------|----------|-------------|------------------|
| AC-CLI-AUTH-UNIFIED | Clinic | `era_clinic_session` httpOnly BFF + Orchestrator UUID `sub` | 🟡 | [ ] | UNIFIED-AUTH-01 API. Negatives: forged/expired access on BFF session; stale `sessionVersion`; refresh without `cookie-parser`; refresh token rejected as access; wrong cookie name blocked. Agency/guest/buyer/portal untouched. |
| AC-HOT-AUTH-UNIFIED | Hotel | `era_hotel_session` (+ agency contour isolated) | 🟡 | [ ] | UNIFIED-AUTH-01 API. Same negatives as clinic row. `era_agency_session` unchanged. |
| AC-FNB-AUTH-UNIFIED | F&B | `era_fnb_session` (+ PIN roster id path) | 🟡 | [ ] | UNIFIED-AUTH-01 API. PIN `StaffRoster` id lookup unchanged; staff `User` uses `controlPlaneUserId` bridge. |
| AC-RTL-AUTH-UNIFIED | Retail | `era_retail_session` | 🟡 | [ ] | UNIFIED-AUTH-01 API. |
| AC-LOG-AUTH-UNIFIED | Logistics | `era_logistics_session` | 🟡 | [ ] | UNIFIED-AUTH-01 API. Nest default `13205`. |
| AC-CON-AUTH-UNIFIED | Construction | `era_construction_session` | 🟡 | [ ] | UNIFIED-AUTH-01 API. Nest default `13206`. |
| AC-CRM-AUTH-UNIFIED | CRM | `era_crm_session` | 🟡 | [ ] | UNIFIED-AUTH-01 API. |
| AC-AUTO-AUTH-UNIFIED | Auto service | `era_auto_service_session` | 🟡 | [ ] | UNIFIED-AUTH-01 API. Nest default `13208`. |
| AC-WHL-AUTH-UNIFIED | Wholesale | `era_wholesale_session` | 🟡 | [ ] | UNIFIED-AUTH-01 API. |
| AC-BANK-AUTH-UNIFIED | Bank ops | `era_bank_session` (`OpsUser`) | 🟡 | [ ] | UNIFIED-AUTH-01 API. **`era_bank_dbo`** / buyer contours untouched. |