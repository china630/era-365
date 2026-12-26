# Coverage — shared definitions

Status taxonomy, actor columns, and regeneration notes. Capability rows are in the satellite files in this directory.

# ERA ecosystem — coverage matrix (Doc / API / UI / actors)

Living matrix for **honest readiness** of capabilities (Doc/API/UI × actors). Replaces optimistic DELIVERY-only summaries.

**Product sell/show / pilot:** [`docs/acceptance/`](../acceptance/README.md) Product-Readiness matrices + [`docs/editions/`](../editions/) — see [ERA-Acceptance-Standard](../products/ERA-Acceptance-Standard.md).  
**Engineering API/DELIVERY %:** [READINESS_MATRIX.md](../READINESS_MATRIX.md).

**Related:** [READINESS_MATRIX.md](../READINESS_MATRIX.md) · [NAFTA_DOC_API_UI_AUDIT.md](../NAFTA_DOC_API_UI_AUDIT.md) · [UI_PLAYBOOK_SATELLITES.md](../UI_PLAYBOOK_SATELLITES.md) · [LOCAL_UAT_GAP_CHECKLIST.md](../LOCAL_UAT_GAP_CHECKLIST.md)

**Last updated:** 2026-12-26

---

## Unified staff auth (cross-cutting)

| ID | Capability | Doc | Notes |
|----|------------|-----|-------|
| PLATFORM-AUTH-UNIFIED | Single password registry, httpOnly `era_<service>_session`, Orchestrator UUID `sub`, multi-org switch | [ADR unified-auth-and-sessions](../adr/unified-auth-and-sessions.md) | Accepted 2026-12-26. **PR2** orch BFF + S2S verify. **PR3** Finance BFF. **PR4** industry + bank ops BFF. **PR5** native support on all eleven staff shells: `@era/satellite-kit/support/bff-route`, S2S `mint-staff-cp-session`, per-satellite Gemini overrides on orchestrator. **PR #227** audits + industry e2e cookie align (see [Industry IM](../acceptance/Industry-Unified-Auth-Implementation-Matrix.md)). |

---

## Status taxonomy

| Status | Meaning | DELIVERY tag |
|--------|---------|--------------|
| **SHIPPED** | Doc + API + UI for declared actor(s) + UAT path without curl | `[x]` |
| **API** | Backend only; operator UI deferred | `[~]` |
| **STUB** | Mock / vendor pending | `[s]` |
| **HEADLESS** | By design (workers, webhooks) | `[h]` + ADR |
| **BLOCKED** | External dependency | `[ ]` + blocker ID |
| **N/A** | Architecture exclusion | omit from denominator |

**Rule:** DELIVERY `[x]` only when status = **SHIPPED** or documented **HEADLESS**. Stub/API rows use `[~]` / `[s]` / `[h]`.

---

## Actor columns

| Column | Who | Examples |
|--------|-----|----------|
| **OpsUI** | Local RBAC staff | `/login`, reception, floor, doctor queue |
| **SatAdmin** | Satellite admin | `/admin/*`, `CLINIC_ADMIN`, `Hotel_Admin` |
| **OrgOwner** | SSO owner | `/workspace`, Home `/` executive block, `BUSINESS_OWNER` |
| **SuperAdmin** | Platform super-admin | Vendor console `platform.era-365.online` short paths (`/billing/*`, `/orgs`, `/mdm/*`, … via `apps/platform-web`); client `app` `/super-admin/*` **redirects** to platform ([ADR platform-console-cutover](../adr/platform-console-cutover.md)); hotel `/admin/import` |

Cell values: **Y** = screen/path exists · **—** = not applicable · **N** = gap

---

## Regeneration

```bash
node scripts/delivery-readiness.mjs          # engineering checkbox %
node scripts/readiness-strict-delivery.mjs   # SHIPPED-only % (excludes [~][s][h])
node scripts/readiness-coverage.mjs          # platform hooks §4
npm run report:ecosystem-readiness           # HTML dashboard (all apps, filters)
```

Interactive report: [ecosystem-readiness-report.html](../ecosystem-readiness-report.html) (open in browser after regen).

Manual rows in this file are authoritative for **actor UI** until `readiness-ui-coverage.mjs` exists.

---
