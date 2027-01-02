# ADR: F&B staff access cards (MSR + RFID)

**Status:** Accepted  
**Date:** 2026-12-20  
**Coverage:** FNB-CARD-01 · SCREEN / API · not SHIPPED

**Related:**

- [fnb-domain-permissions-and-rbac.md](./fnb-domain-permissions-and-rbac.md) — floor identity is `StaffRoster`
- [era-kafe-edition.md](../../era-kafe-edition.md) — PIN is outlet-scoped
- [era-mutation-audit-standard.md](../../era-mutation-audit-standard.md)

---

## Context

Cashiers and waiters sign in on a paired tablet (`/pin`) or the Windows till with a name plus PIN. A side magnetic reader (MSR) and an RFID reader both act as USB HID keyboard wedges. Staff asked to swipe a card to sign in or switch cashier, and to keep PIN as the fallback.

## Decision

1. **Store only a hash.** `StaffRoster` keeps `accessCardHash` (HMAC-SHA256 of `organizationId` + canonical card id), optional `accessCardLast4`, and `accessCardBoundAt`. The raw track, PAN, or RFID UID is never written to the database, audit `changes`, logs, or API responses.
2. **Pepper.** HMAC uses `FNB_ACCESS_CARD_PEPPER` when set, otherwise `AUTH_JWT_SECRET`. Lookup is unique per `(organizationId, accessCardHash)`.
3. **Canonical id.** Track 1 / 2 / 3 yield the digit account id. RFID yields a 6–20 character hex/decimal UID. Keyboard wedges are decoded from `KeyboardEvent.code`, with RU/AZ → EN fallback.
4. **PIN stays.** Card login reuses the PIN session mint, outlet bind, `active`, and `pinLockedUntil`. Unknown / inactive / locked cards fail closed. PIN pad remains on the same screen.
5. **Sign-in mode (org / outlet).** `FnbSetting` key `staff.authMode`: `card_or_pin` (default) or `card_and_pin`. In `card_and_pin`, a swipe only identifies the roster row; the session is minted only after that person's PIN is verified (same orchestrator path as login+PIN). Login+PIN-only floor sign-in is rejected server-side (`POST /api/auth/pin`, desktop pin, card endpoints without PIN). Manager approval accepts manager card + that manager's PIN when mode is `card_and_pin`; permission matrix still applies (a waiter card cannot approve). PIN-only manager approval (`verifyManagerPinWithLockout`) remains when mode is `card_or_pin`.
6. **Bind rights.** Bind, rebind, and revoke require `admin:staff_pin` or `api:labor.roster.write`. A card already bound to another person in the org returns 409 `CARD_DUPLICATE`.
7. **web = exe.** Web `/pin`, floor switch, `/admin/roster`, and the desktop till (Elektra and Classic) share the same card + PIN behaviour.

## Consequences

- A stolen database dump does not reveal card numbers.
- Rebinding replaces the previous hash on that person.
- Readers that type slowly look like manual input and do not fire the burst detector.

## Acceptance

1. Parser fixtures cover Track 1/2/3, truncated tracks, RFID, RU layout codes, and manual search text.  
2. Domain tests cover login, unknown, inactive, locked, bind, rebind, duplicate, revoke, and `card_and_pin` (card+PIN, wrong PIN lockout, manager card approval).  
3. COVERAGE `FNB-CARD-01` = SCREEN. No Scaffold ✅ (no PRD AC sentence; UAT unsigned).  
4. `npm run check:acceptance` PASS.
