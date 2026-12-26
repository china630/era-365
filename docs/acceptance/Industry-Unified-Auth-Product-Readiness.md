# Industry satellites — unified staff auth (Product Readiness)

**SSOT for sell/show:** each line’s `*-Product-Readiness-Matrix.md` — this page is a **rollup summary** only.

**Closeout (2026-12-26 unified-auth PR5 / PR #230):** Header support launcher uses httpOnly BFF on industry satellites (`UNIFIED-AUTH-01` API deepen only). **No** Gate/Demo/Pilot/Edition/Sell rollup change — worst layer stays **🟡**. Implementation: [Industry-Unified-Auth-Implementation-Matrix.md](./Industry-Unified-Auth-Implementation-Matrix.md) (AC-*-AUTH-UNIFIED **🟡**).

**Closeout (2026-12-26 PR #227 audit + re-audit `efb227011`):** Staff login surfaces (`/login`, `/sso/callback`) already **SCREEN** on industry satellites; unified httpOnly sessions deepen **API** honesty (COVERAGE `UNIFIED-AUTH-01` = **API**; re-audit: `/api/auth/me` OR lookup, RSC cookie via instrumentation, kit `cookie-header`). **No** line flips Gate, Demo, Pilot, Edition, or Sell claim. Per-line UI rollup stays **🟡** (SCREEN until UAT-SMOKE multi-org). Implementation: [Industry-Unified-Auth-Implementation-Matrix.md](./Industry-Unified-Auth-Implementation-Matrix.md) (all AC-*-AUTH-UNIFIED **🟡**, out of BE rollup).

| Line | Gate | BE | UI (staff login) | Demo | Pilot | Edition / Sell |
|------|------|----|------------------|------|-------|----------------|
| Clinic | unchanged | unchanged | 🟡 SCREEN; AC-CLI-AUTH-UNIFIED 🟡 | unchanged | unchanged | `clinic.yaml` untouched |
| Hotel | unchanged | unchanged | 🟡 SCREEN; AC-HOT-AUTH-UNIFIED 🟡 | unchanged | unchanged | `hotel.yaml` untouched |
| F&B | unchanged | unchanged | 🟡 SCREEN; AC-FNB-AUTH-UNIFIED 🟡 | unchanged | unchanged | `fnb.yaml` untouched |
| Retail | unchanged | unchanged | 🟡 SCREEN; AC-RTL-AUTH-UNIFIED 🟡 | unchanged | unchanged | `retail.yaml` untouched |
| Logistics | unchanged | unchanged | 🟡 SCREEN; AC-LOG-AUTH-UNIFIED 🟡 | unchanged | unchanged | `logistics.yaml` untouched |
| Construction | unchanged | unchanged | 🟡 SCREEN; AC-CON-AUTH-UNIFIED 🟡 | unchanged | unchanged | `construction.yaml` untouched |
| CRM | unchanged | unchanged | 🟡 SCREEN; AC-CRM-AUTH-UNIFIED 🟡 | unchanged | unchanged | `crm.yaml` untouched |
| Auto service | unchanged | unchanged | 🟡 SCREEN; AC-AUTO-AUTH-UNIFIED 🟡 | unchanged | unchanged | `auto-service.yaml` untouched |
| Wholesale | unchanged | unchanged | 🟡 SCREEN; AC-WHL-AUTH-UNIFIED 🟡 | unchanged | unchanged | `wholesale.yaml` untouched |
| Bank ops | unchanged | unchanged | 🟡 SCREEN; AC-BANK-AUTH-UNIFIED 🟡 | unchanged | unchanged | Bank module sell via Bank PRM; DBO separate |

`era-readiness-matrix` **N/A** (product acceptance track, not DELIVERY %).