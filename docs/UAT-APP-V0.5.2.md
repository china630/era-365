# UAT — ERA Lab Connector 0.5.2

Field check on a laboratory PC against the nightly clinic. Not a GA sign-off. 0.5.1 checks in `docs/UAT-APP-V0.5.1.md` still apply.

1. After the connector starts, each live listener exists on the clinic as a device. An existing listener keeps its port, ACK and send mode. New devices start in tech review.
2. Open «Kod təyin et» on a row whose raw name is `WBC, GRA, PCT`. The dialog shows three rows. GRA is prefilled `NEUT#` and PCT is prefilled `PLT-PCT` when the server map has no other target. Saving does not send a comma inside one code.
3. Click a sample id on Lövhə. The sample card opens. Gələnlər and Uyğunsuz show only that sample. Clear filter restores the full lists.
4. A packet that names a patient and has only unrecognised codes is on Uyğunsuz and is not on that patient's board panel. An unrecognised code inside a sample that already has a recognised code stays on that sample.
5. Dry-run `POST /api/admin/lis-connectors/:id/backfill-devices` with `{ "dryRun": true }` writes nothing. Apply is a separate step and is not part of this UAT pass.
