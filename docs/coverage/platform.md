# Coverage — platform

Update **this** file when a platform capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## Shared ops UI shell · desktop root rem scale

| ID | Capability | OpsUI | SatAdmin | Status | Blocker |
|----|------------|-------|----------|--------|---------|
| CP-UI-SHELL-02 | Desktop 80% density via `html` rem root (12.8px), not CSS `zoom` | Y all industry + finance + orch ops shells import `@era/satellite-kit/ui/era-desktop-root-scale.css`; `body { font-size: 1rem }`; `lint:no-text-px` | — | — | API | `docs/UI_SHELL_CONTRACT.md`; ADR `docs/adr/era-desktop-root-rem-scale.md`; shell-parity contract `12.8/16`. Typography rem migration ~3k replacements; hotel room plan grid layout in rem. Finance bespoke `Sidebar.tsx` nav uses `text-base` (same as kit `SIDEBAR_LINK_CLASS`). **Actor columns unchanged** on capability rows. Not SHIPPED — mechanical density; no PRD AC / negative path → not Scaffold ✅. Gate `qa:shell` geometry updated; sell/editions untouched. **2026-12-28** |

## Industry satellites · FX (indirect)


---

## Production calendar (reference data)


---

## Industry VÖEN preview (platform gateway target; legacy Finance BFF pre-W2)

| ID | Capability | OpsUI | SatAdmin | Status | Blocker |
|----|------------|-------|----------|--------|---------|
| IND-VOEN-01 | VoenLookupField + `/api/counterparties/voen-preview` | Y | Y | SHIPPED | DH-006 hub; live e-taxes BLOCKED. **2026-12-10** the hotel route is native Nest and still passes the request URL into the preview helper. Stays SHIPPED. |

### era-crm v3.0


### era-crm integrations & sales hygiene (planned wave)


ADR index: [docs/adr/crm/README.md](../adr/crm/README.md) · party: [crm/crm-lead-party-model-and-prospect-import](../adr/crm/crm-lead-party-model-and-prospect-import.md)

---

## Other industry satellites

Modal CRUD audit (LOCAL_UAT §5): **Partial** for FB, Ret, Log, Con, CRM, Auto, Cli (pre-this-PR), Who. See per-app DELIVERY `[~]` rows.

**era-bank-core:** L1 kernel = **HEADLESS** (no UI). **era-bank** ops satellite UI = **API / playbook 🟡** (teller back-office, BFF-only — no local ledger; not product GA). **era-bank-dbo** = customer channel (separate UX standard).

**`@era/fiscal` Omnitech F4 (2026-12-22):** OmniCashier API v2 driver lives only in `packages/era-fiscal`. Live certified KKM stays STUB/VENDOR until field hardware UAT. Satellites remain vendor-blind. Hotel, F&B, clinic, retail, auto-service, and wholesale persist kit `fiscalMetadata`. Logistics, construction, CRM, bank, and lab-connector have no KKM receipt path.

**Omnitech policy + queue (2026-12-23, merged PR #201):** org `fiscalSettings` (`depositFiscalMode`, `mixedTenderReceiptMode`) on orchestrator Payments → Omnitech policy; Sync `fiscalSettings`. Durable `FiscalSaleQueue` on hotel, clinic, F&B, retail, auto-service, wholesale; Nest background queue drain; history-before-retry; `IN_FLIGHT` with stale reclaim (`ERA_FISCAL_QUEUE_IN_FLIGHT_STALE_MS`); completion hooks write fiscal ids back; prepay `check_type` 34; API **6.20** offset (`parents`, full items, scaled `sum`/`vatAmounts`, `incomingSum`=cash); history `date_start`/`date_end`. Live KKM stays VENDOR/STUB — no Scaffold ✅ / `ga` / Pilot flip.

### Variant A access matrix (industry satellites)


---
