# UAT — ERA Lab Connector 0.5.0

Manual checklist for the laboratory PC after the connector build **0.5.0** is installed. Capture one screenshot per row (az, and ru where the copy differs). Do not use production secrets in the screenshot filenames.

## Precondition

- Install prerelease `lis-connector-v0.5.0` from GitHub Releases after the release workflow has been started (not part of the source change): `era-lab-connector-0.5.0-windows-amd64.exe` or the zip of the same name. Do not build on the laboratory PC. The exe is not Authenticode-signed; Windows SmartScreen may warn.
- Clinic server is the nightly image that includes `dev` `9459c994` (`GET /api/lis/v1/config` with `analytes` and device `codeMap`, `POST /api/lis/v1/raw-results`).
- 0.4.8 → 0.5.0 uses the same update key as 0.4.6. Builds 0.4.4 and 0.4.5 still need a manual install.

## Checklist

| # | Check | Pass |
|---|---|---|
| 1 | About shows v0.5.0. | |
| 2 | After config refresh, a dictionary code that exists only on the server is used for labels and norms. The connector does not fall back to a builtin analyte list. | |
| 3 | A result for an already closed order shows **Bağlanıb** and is not sent again. | |
| 4 | The chemistry analyzer column and listener row say **Mindray BS-240Pro** (not Mindray BC (HL7), not “BS-240Pro (biochemistry)”). BC-6000, if present, stays Mindray BC (HL7). | |
| 5 | `GET /api/lis/v1/config` and a patient result post succeed against the nightly server (200, not `SATELLITE_ORG_UNBOUND`). | |

## What stays from 0.4.8

Sleep/wake of the TCP session, Finecare ACK mirror, manual entry, and one card per sample id are unchanged. See `release-notes/0.4.8.md` and `docs/UAT-APP-V0.4.7.md` for those rows.
