# Changelog

## 0.5.0

Portable Windows build. Field UAT stays open (`docs/UAT-APP-V0.5.0.md`). Not a GA release. The GitHub release workflow is not started from this change.

- Analyte dictionary and device code maps come from `GET /api/lis/v1/config` (already on clinic `dev` from #21). The connector does not keep a builtin map as authority after that payload is applied.
- A result whose order is already closed is stored as final and shown as **Bağlanıb** (`queue.status.CLOSED_ORDER`). The row is not sent again.
- The chemistry analyzer label is **Mindray BS-240Pro** (listener ids `mindray` / `mindray-hl7`, and strings that name BS-240 or BS-240Pro). Mindray BC-6000 / BC-6200 stay **Mindray BC (HL7)**.

Earlier notes: `release-notes/`.
