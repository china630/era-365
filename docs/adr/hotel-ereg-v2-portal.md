# ADR: e-regv2 migration portal and MDM passport history

## Context

Foreign guests in Azerbaijan are registered on `https://e-regv2.migration.gov.az` (ASP.NET MVC + AngularJS). The hotel already had a migration queue and a GMS email-OTP stub (`hotel_migration_pro`). Passport scans lived only in a browser object URL and disappeared when the scan dialog closed. MDM stored one identity document per kind.

## Decision

- **SKU.** The whole migration contour stays the existing priced module `hotel_migration_pro` (alias `migration_pro`): `/migration`, `/settings/migration`, `/api/migration/**` (session, captcha, 2FA, catalogs, send, sync, notification, Bitirmək), and the check-in enqueue. When the SKU is off, check-in does not create a queue row. The menu hides the section when the org module list is known and does not include the SKU. A direct open shows the standard upgrade banner. APIs fail closed with the existing module gate.
- **Passport scans are not that SKU.** Compressed scans (`image/jpeg` or `image/webp`, at most 5 MB) are stored under the object-storage prefix `mdm/identity-documents/` (local root, or `STORAGE_DRIVER=s3` via `@era/storage`, optional bucket `MDM_DOCUMENT_S3_BUCKET`). The database stores the key, content type, size, and sha256. Bytes are not a column and are not left in `URL.createObjectURL`. PDF is refused until the page is converted to an image, because the portal accepts `image/*` only. `POST /api/identity-scans` is outside `/api/migration`.
- **MDM history.** `PersonIdentityDocument` keeps every passport. One current row per person and kind (partial unique index). A new current row archives the previous one. Portal fields: `issuingCountry`, `birthCountry`, `livingCountry`, issuing authority, issuing organisation, issue and expiry dates. Scan rows point at the object key.
- **Portal client.** `EregV2Client` speaks the portal JSON envelope. Every call sends `custom-source: 1`. POST/PUT/PATCH send `RequestVerificationToken` taken from the login page. Cookies stay sealed with the existing AES-GCM box (`GmsSecretBox`). The portal password is sealed the same way and is never returned to the browser. `TwoFactorCodeProvider` is `manual` now; `email-forward` and `imap` are ports that fail until configured.
- **Working window.** The GMS clock is a hotel setting on `HotelMigrationSettings` (`serviceHoursCheck`, `serviceTimeZone`, `serviceHoursJson`), edited on Settings → Migration. The code constant is only the initial value written when the hotel has not saved a row yet: check on, `Asia/Baku`, Monday–Friday 09:00–18:00, Saturday 09:00–13:00, Sunday off. Open/closed, the info banner, and defer all read the saved row. Outside that window a portal timeout or a missing email code is informational. `POST /api/migration/ereg/defer` and a failed send do not delete `TO_SEND` / `NEEDS_TERMINATION`, drafts, or scans, and they do not roll back check-in or check-out. Reception signs in once in the next window and sends the queued batch.
- **Funnel.** Check-in of a guest whose citizenship is not AZ creates `TO_SEND` and does not call the portal. Operator send moves the row to `SUBMITTED` (portal 2/3). Sync maps `1` → `ACTIVE`, `4` → `REJECTED` (reason text kept), `7` → `CANCELLED`, `10` → `TERMINATED`. Check-out of `SUBMITTED` or `ACTIVE` sets `NEEDS_TERMINATION` so the operator can run Bitirmək. A later sync does not clear that flag until the portal reports 7 or 10.
- **Not in this change.** Live mailbox reading, a certified production cutover, and field UAT. The GMS email-OTP dialog stays as the previous stub.

## Consequences

- AC-HOT-EREG stays 🟡 and out of the Scaffold BE rollup. No new Scaffold ✅. Gate and Pilot stay as they are. `hotel.yaml` only records that the contour is `hotel_migration_pro` and that passport history is not that SKU.
- A missed Bitirmək is an operator step on purpose. The amber row is the reminder, not an automatic portal call.
