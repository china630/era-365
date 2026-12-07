# Lab connector — sort, sample cards, sample ID

Branch: `feat/lab-connector-sort-panels` (from `origin/fix/lab-connector-mindray-chol-filter`).

## 2. How frames land today

- Connector identity is per frame (`internal/core/capture/engine.go` `ExtractIdentity`). Finecare TCP is HL7: sample key was **OBR-3 as a whole field** (`ident.go` `extractHL7ID`). Mythic is the `PID;` line (`mythicc2/parse.go`), not SID.
- Clinic distribution (`lab-distributor.service.ts` `listCandidateOrders` / `pickOrder`) picks an **open lab order for the patient** that still needs that analyte. It does **not** key off the sample id. Several Finecare frames for one patient therefore share one order only when that order already has each analyte as an item. Otherwise each row becomes `NO_ITEM` / device storage, and the board used to dump every orphan into **one** `unordered` card (`lab-patient-board.service.ts`).
- `LabRawResult.sampleKey` already exists. `labOrderIdHint` is written when a row waits for send.

## 2. What changed

- If an earlier row of the same `sampleKey` already has `labOrderIdHint`, later analytes of that patient pin to **that** order (`preferOrderForSample`).
- Orphans on the board are one card **per sample key** (`groupOrphansBySample`), rows sorted by analyte code. No new order is created when none exists.

## 3. Why the sample id is missed, and why a manual id rolled back

- Finecare: OBR-3 often looks like `002721^rack` or has spaces. The whole field failed `Normalize` (digits only) → `bad_format` / no id. Mythic: empty `PID;` ignored `SID`.
- Manual id is saved in the unmatched repo (`AssignID` → `SetPid`) **before** the server call. The open list was rebuilt from the **original packet** (`PatientRaw` on the frame) and skipped the stored row when the packet id was already listed, so the screen showed the old id after refresh. `/api/lis/v1` 500 (PR #19, not on prod) only fails the send; it is not what overwrote the local id.

## 3. What changed

- Finecare id: first HL7 component of OBR-3, spaces removed; OBR-2 if OBR-3 is empty. Mythic: if PID does not normalize, use SID.
- `ListUnmatched` overlays `PidCurrent` from the local repo onto the packet row, including when the server send failed.

## Tests

- `go test` `TestFinecareSampleIDIgnoresSpacesAndComponent`, `TestMythicFallsBackToSIDWhenPIDEmpty`, `TestAssignIDKeepsManualIDWhenServerOrdersFail` — PASS
- `npx jest --ci --maxWorkers=2 src/domain/lab/__tests__/lab-sample-card.spec.ts` — PASS (5 rows, one sample card; pin to existing order)
- vitest `tableSort.spec.ts` — after import fix

## Left

- Code maps, catalog, and unit conversion were not touched.
- Sorting is on Incoming, Unmatched, and Queue (date newest first). Other history grids still use their previous order.
- A missing lab order is still not auto-created; those rows share an unordered card by sample id.
