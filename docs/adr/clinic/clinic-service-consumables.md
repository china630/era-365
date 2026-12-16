# ADR: Clinic service consumables (procedures, lab, diagnostics, visits)

**Status:** Accepted — 2026-12-14  
**Scope:** `era-clinic` consumable BOM and delivery, `era-hotel-pms` internal consumption + night audit, `era-finance-core` day document and standalone write-off. Not retail POS. Not pharmacy. Not inpatient MAR / bed-day.

Related: [clinic-procedure-consumable-ttk.md](./clinic-procedure-consumable-ttk.md) · [hotel-fo-business-day-checkin-out.md](../hotel-fo-business-day-checkin-out.md) · [HOSPITALITY_FINANCE_BOUNDARY.md](../../HOSPITALITY_FINANCE_BOUNDARY.md) · [sanatorium-vnext.md](./sanatorium-vnext.md) (SV12)

## Context

Only procedures write off stock today (`ProcedureConsumableLine`). A Nafta department posts those lines through `consumption_outbox` → hotel `InternalConsumption` → night-audit quantity purpose `procedure_consumable` → Finance day document (Dr operating expense / Cr warehouse, same accounts as `adjustStock`: Dr 731 / Cr 201 or 204). A standalone clinic sends `SATELLITE_CLINIC_PROCEDURE_COMPLETED` and Finance `writeOffClinicProcedureConsumables` (warn + skip unknown SKU, allow negative).

Lab analyses and diagnostics are `DiagnosticService` rows executed as `LabOrder`. Visits are `Visit` + `VisitServiceLine`. None of them have a BOM. Lab and visit completion events used a fresh correlation id, so Finance could not dedupe a replay.

The live procedure path also had five gaps: the outbox row was inserted before the status change; unsent rows flushed only on the next completion; the business date was the Asia/Baku wall day; a department clinic without `hotelOrganizationId` threw and blocked the nurse; a complete call could pass arbitrary lines instead of the TTK.

## Decision

### D1 — One delivery contour, mode per clinic organization

Every service kind uses the same delivery as procedures.

| Mode | When | Path |
|------|------|------|
| `AUTO` (default) | Department (`revenueRouting=PARENT`, events silenced) | outbox → hotel `InternalConsumption` → night-audit day document |
| `AUTO` | Standalone | satellite event → Finance write-off |
| `NIGHT_AUDIT` | Forced | hotel path even for a standalone clinic (needs `hotelOrganizationId`) |
| `DIRECT` | Forced | finance event even for a department |

`AUTO` is the current behaviour. `ClinicCutoverPolicy.consumableDeliveryMode` stores the setting (default `AUTO`). SatAdmin changes it at Settings → money, `PUT /api/admin/consumable-delivery`. Orchestrator cutover sync does not write this column, so a sync does not reset the mode.

`NIGHT_AUDIT` posts stock only through the hotel outbox. The revenue event, when it is still published, carries an empty `lines` array so Finance does not write the same stock again. `DIRECT` on a department clinic does not un-silence the revenue event (the hotel day document still owns the charge). Stock goes out as `SATELLITE_CLINIC_CONSUMABLE_USED`, which is not a revenue event. Finance writes it with the same warn+skip `adjustStock` path (Dr 731 / Cr 201 or 204). A standalone `DIRECT` clinic keeps stock on the existing procedure event and does not emit the stock event as well.

### D2 — Generic BOM, procedures stay on the existing table

`ServiceConsumableLine`: `serviceKind` `PROCEDURE|LAB|DIAGNOSTIC|VISIT`, `serviceId`, `sku`, `qty`, `lossCoefficient`, `basis` `PER_SERVICE|PER_COLLECTION` (default `PER_SERVICE`).

Procedures keep reading `ProcedureConsumableLine`. `wasteFactor` is the loss coefficient (UI label). No copy of procedure rows into the new table.

### D3 — Usage journal

`ConsumableUsage` stores one row per idempotency key (unique). It is the basis for a later reversal. Procedure completion writes the journal in parallel and does not change what is posted.

### D4 — When stock moves

| Kind | Moment | Basis |
|------|--------|--------|
| Procedure | `COMPLETED` | per session (`PER_SERVICE`) |
| Lab | specimen collection. A recollect / rejected sample writes off again (new specimen id). Cancel after collection does not undo the row in this wave | `PER_SERVICE` per test, or `PER_COLLECTION` once per SKU + container type inside that collection |
| Diagnostic (US, ECG, X-ray, functional, endoscopy) | study completed | `PER_SERVICE` unless the line says otherwise |
| Visit | visit completed | `PER_SERVICE`. Empty BOM by default |
| Inpatient MAR / bed-day | out of scope | — |

Empty BOM = no stock movement. Never invent a dummy SKU.

### D5 — Idempotency

Procedure hotel key stays `clinic-proc:{orderId}:{index}`. Lab collection key includes specimen id (recollect is a new key). Diagnostic and visit keys include the order or visit id and the line index. Finance correlation id for lab completion is the lab order id. Finance correlation id for visit completion is the visit id. Procedure correlation id stays the procedure order id.

### D6 — Procedure path reliability (this wave)

1. Status change and outbox insert commit in one transaction. The hotel HTTP flush runs after commit. A flush error leaves the row `PENDING` and does not roll back `COMPLETED`.
2. `POST /api/cron/consumption-outbox-flush` retries `PENDING` and `FLAGGED` rows with exponential backoff (30s, doubling, cap 2h). The hotel `sourceRef` is unique, so a retry does not double-post.
3. The business date is the hotel open business day (`GET /api/internal/v1/business-date`). A closed date still lands on the open day inside hotel `recordInternalConsumption`. The Asia/Baku wall date is not the posting date.
4. Missing `hotelOrganizationId`, or a hotel date that cannot be read, stores `FLAGGED` with `flaggedReason`, logs, and does not throw. The nurse completion stands.
5. Manual `consumableLines` are ignored unless the caller has `api:procedure.consumable.override`. Either way the audit row is `CONSUMABLE_OVERRIDE` or `CONSUMABLE_LINES_IGNORED`. The TTK remains the default.

### D7 — Unknown SKU on the hotel day document

Finance `explodeQtyLines` rejects the whole day document when a SKU is missing from the hotel catalog, including amount 0 ([HOSPITALITY_FINANCE_BOUNDARY.md](../../HOSPITALITY_FINANCE_BOUNDARY.md)). The standalone write-off warns and skips that line. This ADR does **not** change the day-document rule. New kinds that travel through night audit inherit the existing refusal. A skip-and-warn on the day document would change live procedure behaviour and is out of this decision.

### D8 — Accounts

Night-audit purpose `procedure_consumable` debits the operating-expense account (NAS `SATELLITE_GL_OPS_USE`, the 731 expense) and credits the warehouse inventory account (201 or 204). A later generic purpose, if added, maps to the same two accounts. Standalone `adjustStock` stays Dr 731 / Cr 201 or 204, warn + post, unknown SKU skipped.

## Waves

| Wave | Scope | Status |
|------|--------|--------|
| Reliability + this ADR | D6, correlation ids, loss-coefficient field on procedure TTK | shipped in the reliability change |
| Generic model | `ServiceConsumableLine`, `ConsumableUsage`, delivery mode; procedures write the journal without a behaviour change | this change |
| Lab + diagnostics | BOM UI, collection write-off, `PER_COLLECTION` dedupe, recollection, diagnostic completion | this change |
| Visits | same BOM, write-off on visit completion, empty by default | this change |

## Out of scope

Inpatient MAR and bed-day. Retail pharmacy / Rx. Clinic-local inventory as source of truth. Reversal UI. Changing unknown-SKU refusal on the hotel day document.

## COVERAGE

`CLI-47` stays **API** (UAT open, not SHIPPED). `CLI-SVC-CONS-01` now includes lab collection write-off and diagnostic completion write-off. Visit lines use the same BOM and write off on visit completion. The BOM stays empty until an admin adds a line (not SHIPPED). Lab and diagnostic lines that travel through night audit keep `source: clinic`, so the day-document purpose stays `procedure_consumable` and an unknown hotel SKU still rejects the whole document.
