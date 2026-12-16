# Coverage — data-hub

Update **this** file when a data-hub capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## era-data-hub · FX (reference data)

| ID | Capability | Doc | API | Status | Blocker |
|----|------------|-----|-----|--------|---------|
| DH-REGISTRY | Hub `/registry/v1` health + auth | ADR | Y | HEADLESS | service token. **2026-12-10** production requires `DATA_HUB_SERVICE_TOKEN` (no public default). Actors unchanged. Status stays HEADLESS |
| DH-FX-01 | Hub FX ingest + `/fx/*` API | TZ §FX | Y | SHIPPED | FX switch in `/super-admin/reference` **and** `platform…/reference`. Ingest 09:30 Baku every 30 min; XML `Date` → FINAL even if the number is unchanged |
| DH-CUR-01 | Hub ISO currency catalog `/currencies` | ADR | Y | SHIPPED | sync-from-finance; ≠ FX |
| FC-DH-001 | Finance FX consumer | PRD §4.18 | Y | SHIPPED | Dashboard `fallback=previous`; postings stay on the document date |
| FC-DH-002 | Finance HS/customs tariffs | PRD §4.18 | Y | SHIPPED | — |
| FC-DH-003 | Finance calendar consumer | PRD §4.18 | Y | SHIPPED | Excel org reads the workbook (day, range, add-business-days) |
| FC-DH-004…010 | Banks/IBAN/VÖEN/geo/UoM/tax/CoA | PRD §4.18 | Y | SHIPPED | hub + fallback |
| FC-DH-011 | ISO currency catalog (hub SoR) | ADR hub | Y `/system/currencies` | SHIPPED | FK cache; admin read-only |
| FC-DH-COA | PostingRole de-hardcode CI | TZ §28.3 | — | HEADLESS | `lint-nas-literals.mjs` |

---

## Bank sanctions (external)
| ID | Capability | OpsUI | Status | Blocker |
|----|------------|-------|--------|---------|
| FC-DH-006-ETAXES | Live e-taxes VÖEN fallback | — | BLOCKED | [etaxes-voen-unblock-checklist](../adr/etaxes-voen-unblock-checklist.md) |
