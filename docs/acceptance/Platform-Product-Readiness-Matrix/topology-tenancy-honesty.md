## Topology / tenancy (honesty)

| Claim | Reality |
|-------|---------|
| SHARED SaaS pool (many orgs, one clinic/hotel DB) | **Not built** (schema-ready + kit filter + two-org UAT outline; pool ops open) — Nafta = DEDICATED/ONPREM; AC-CP-TOPO 🟡 **in BE rollup** (not Scaffold ✅); still not sellable |
| Automated SHARED ⇄ DEDICATED ⇄ ONPREM | **API scaffold only** — PlacementBatch Wave 2 Start→CONFIGURE (recipe + agent lab/compose probe + process log) + SHARED↔ONPREM reject; **not sellable** live migrate |
| Org UUID bind from Super-admin | **API** (CP-BIND-01 / AC-CP-BIND ✅ Scaffold BE) — Sync + kit boot; deny bad token 401; not Pilot / not sell |
| Desired-state runtime config (SSO / PSA / event) | **API** (CP-CFG-01 / AC-CP-CFG ✅ Scaffold BE) via Sync → industry + Finance Nest; deny missing Bearer / short SSO; not Pilot. **2026-11-25:** clinic image accepts the Sync POST. Finance image still returns 400 on `placementFreeze`. A folklore event token still skips the minute pull |
| Additive `organizationId` on satellite tenant rows | **API** (CP-TENANT-01) — clinic/hotel/fnb/retail roots + kit filter; UAT outline in clinic UAT-SMOKE (pending field); not a live SHARED pool |
| Mix hotel DEDICATED + clinic SHARED | Allowed **sales shape** after endpoints+events; not Nafta default; not demoable as one DB |
| Source license SKU | Commercial offer, not a topology — not in edition yaml yet |
| License term by topology | **API + SuperAdmin UI** (CP-LIC-01) — SHARED=system trial; DEDICATED/ONPREM=no trial + perpetual until admin sets a date. Not a SHARED pool. ONPREM remote term only while cloud CP is reachable |

Canon: [`docs/adr/deployment-topology.md`](../../adr/deployment-topology.md).
