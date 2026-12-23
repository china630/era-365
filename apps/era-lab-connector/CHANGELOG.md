# Changelog

## 0.5.3

TypeScript build fix for the patient board (`BoardAnalyteRow.unit` for catalog unit mismatch checks). QA PR workflow runs frontend `tsc` and production build on lab-connector diffs. Carries PR #200 shell UX (board legends, date window alignment, lab value display rounding and unit warnings) without changing 0.5.2 binaries already released.

## 0.5.2

Device types, sample-level move, and a per-code «Kod təyin et» dialog. Field UAT stays open (`docs/UAT-APP-V0.5.2.md`). Not a GA release. The Windows release workflow is not dispatched from this change.

## 0.5.1

Board and pipeline fixes on top of 0.5.0. Field UAT stays open (`docs/UAT-APP-V0.5.1.md`). Not a GA release.

- The patient board shows unordered analyzer rows and completed panels that already have results. A completed panel is muted, badged closed, and has no send button.
- “Sifarişə bağla” lists that patient’s open orders (any day) and says so when there are none.
- The unmatched badge, footer, and open tab count the same rows. Testlər is recognized/total.
- HL7 units decode latin1 µ before parse. Packet size is kept when metadata is updated.
- The board date control is a window from the selected Asia/Baku day through today, filtered on connector `receivedAt`, not the analyzer clock.
- Column headers on Lövhə sort the list. Uyğunsuz and Gələnlər already sorted.
- Finecare code `70` and the name Total IgE map to catalog `IGE-TOT`. Mindray Total Cholesterol stays `CHOL`. `AST/ALT` stays ignored: the catalog has AST and ALT separately and no ratio code.
- Clinic boot and `db:seed` upsert `lis_profile_template` from the built-in catalog. That does not create `lis_device` or `lis_code_map` rows; those still need a connector device.

## 0.5.0

Portable Windows build. Field UAT stays open (`docs/UAT-APP-V0.5.0.md`). Not a GA release. The GitHub release workflow is not started from this change.

- Analyte dictionary and device code maps come from `GET /api/lis/v1/config` (already on clinic `dev` from #21). The connector does not keep a builtin map as authority after that payload is applied.
- A result whose order is already closed is stored as final and shown as **Bağlanıb** (`queue.status.CLOSED_ORDER`). The row is not sent again.
- The chemistry analyzer label is **Mindray BS-240Pro** (listener ids `mindray` / `mindray-hl7`, and strings that name BS-240 or BS-240Pro). Mindray BC-6000 / BC-6200 stay **Mindray BC (HL7)**.

Earlier notes: `release-notes/`.
