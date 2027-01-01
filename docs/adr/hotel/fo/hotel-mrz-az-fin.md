# Hotel MRZ: AZ ID FIN and guest match

## Status

Accepted (2026-12-12).

## Context

Azerbaijan ID cards are ICAO TD1. The card number (`AB2216647`) and the 7-character FIN (`0YXFST6` in optional data) are different values. `POST /api/guests` accepted `nationalIdFin` and then dropped it, so the FIN never became a `GuestDocument`. Guest match started from the raw MRZ name, so a shared name could beat a unique FIN.

## Decision

- The hotel parser and the guest-app parser read TD1, TD2, and TD3. Lines are chosen by check digits. A 90 / 88 / 72 character string with no line breaks is split into TD1 / TD3 / TD2.
- The name line repairs OCR filler `<` read as `K`, `C`, or `L`. A run of three or more trailing `K`/`C`/`L` on a full name cell is filler. Exactly `KK`/`CC`/`LL` at the end of that cell stays in the name. A surname with no given name (`SUKARNO<<<<`) is a mononym and keeps `checksOk` when the check digits pass. A name with no separator at all still has `checksOk` false.
- Numeric cells accept OCR `O→0`, `I`/`L→1`, `B→8` only when the check digit then passes. Spaces in a line become `<`. Birth dates are not in the future. An impossible month or day is empty and clears `checksOk`. A TD1 check-digit cell of `<` continues the document number into optional data.
- Personal number rules: AZ FIN (`isValidAzFin`), KZ 12-digit IIN, UZ 14-digit PINFL, TR 11-digit TCKN, GE 11-digit number. No other country, including ICAO specimens, maps optional data to a personal number. Document code `I*` / `A*` / `C*` is `ID_CARD`. `P*` is `PASSPORT`.
- ICAO alpha-3 (and Germany `D`, British `GBD`/`GBN`/`GBO`/`GBP`/`GBS`, Kosovo `RKS`) maps to ISO alpha-2. `UTO`, `XXA`, `XXB`, `XXC`, and `XXX` map to `XX` and do not block save.
- `nationalIdFin` / MDM `AZ_FIN` / check-in `hasFin` come only from `GuestDocument` type `FIN` or `NATIONAL_ID` whose number is a valid AZ FIN. An `ID_CARD` serial is never that value and is never written into `passportNo`.
- A scan upserts `(guestId, docType, normalized number)`. The same number updates expiry, issuing country, and `mrzNameField`. A different number stays on file; the new row becomes primary and the previous primary of that type is cleared. The guest PATCH does not also send `passportNumber`, so the scan does not create a second passport.
- Replace sends only non-empty `middleName`, `sex`, and `birthDate`. Confirming a `fin`, `mrz`, or `passport` hit writes the scanned document onto that guest. A failed check digit needs an explicit confirm. An expired date is a warning and stays editable.
- `matchMrzGuest` returns none until `checksOk`. It does not load every guest: the query is FIN/NATIONAL_ID number, passport or ID-card number, MRZ name, or birth date. One exact FIN hit (case and spaces ignored, types `FIN` and `NATIONAL_ID` only) wins, then the raw MRZ name on a passport or ID card, then that document number.

## Consequences

- A scanned AZ ID can create the FIN document and the ID card document in one save. Repeating the scan updates that pair instead of inserting another passport.
- An `ID_CARD` row is matched by its serial or MRZ name, not as a FIN. A historical FIN that was stored only as `ID_CARD` no longer fills `nationalIdFin`.
- Clearing `middleName` stores null and rebuilds `fullName` without the old patronymic. `assertGuestGenderChangeAllowed` runs before any MDM or document write. Clearing `Guest.phone` clears `MOBILE` / `PHONE` / `WHATSAPP` contacts.
- HOT-MRZ-01 stays API. AC-HOT-MRZ stays 🟡. Field UAT §2 3a is still open. This ADR does not change sell or `hotel.yaml`.
