# Hotel MRZ: AZ ID FIN and guest match

## Status

Accepted (2026-12-12).

## Context

Azerbaijan ID cards are ICAO TD1. The card number (`AB2216647`) and the 7-character FIN (`0YXFST6` in optional data) are different values. `POST /api/guests` accepted `nationalIdFin` and then dropped it, so the FIN never became a `GuestDocument`. Guest match started from the raw MRZ name, so a shared name could beat a unique FIN.

## Decision

- The hotel parser and the guest-app parser read TD1, TD2, and TD3. Lines are chosen by check digits. A 90 / 88 / 72 character string with no line breaks is split into TD1 / TD3 / TD2.
- The name line repairs OCR filler `<` read as `K`, `C`, or `L`. If the surname and given name still cannot be split, `checksOk` is false.
- Personal number rules: AZ FIN (`isValidAzFin`), KZ 12-digit IIN, UZ 14-digit PINFL, TR 11-digit TCKN, GE 11-digit number. Any other country keeps a non-empty alphanumeric value. Document code `I*` / `A*` / `C*` is `ID_CARD`. `P*` is `PASSPORT`.
- `nationalIdFin` on create and on `patchGuestFull` is written by `syncGuestIdentityDocuments` as `GuestDocument` type `FIN` (still in `GUEST_FIN_DOC_TYPES`). An existing `ID_CARD` with a different number is the card serial and is not overwritten. The Guest row still has no FIN column.
- `matchMrzGuest` treats one exact FIN hit (case and spaces ignored, types `ID_CARD`, `FIN`, `NATIONAL_ID`) as the guest, ahead of the raw MRZ name, the passport number, and the name plus date of birth.

## Consequences

- A scanned AZ ID can create the FIN document and the ID card document in one save.
- Historical FIN rows stored as `ID_CARD` still match and still show on the guest list.
- HOT-MRZ-01 stays API. AC-HOT-MRZ stays 🟡. Field UAT §2 3a is still open. This ADR does not change sell or `hotel.yaml`.
