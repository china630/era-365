## T-48 guest modules (org switches, not priced SKUs)

| Route | API | Notes |
|-------|-----|-------|
| `/migration` | `POST /api/migration/gms/otp/request`, `POST …/otp/confirm`, `GET …/gms/session`, `POST /api/migration/:id/gms/submit`, `GET …/gms/status`, `POST …/gms/resend` | GMS email-OTP. Code is hashed, portal token is sealed. Phases AWAITING / SENT / REGISTERED / ERROR. Same SKU as e-regv2 |
| `/migration` | `GET/PUT /api/migration/ereg/settings`, `GET …/session`, `GET …/captcha`, `POST …/two-factor`, `POST …/sign-in`, `POST …/two-factor/resend`, `POST …/catalogs/refresh`, `POST …/sync`, `POST …/poll`, `GET …/addresses`, `GET/PUT …/applications/:id`, `GET …/history`, `POST …/send`, `POST …/edit`, `POST …/terminate`, `POST …/cancel`, `GET …/notification`, `POST …/notification/confirm`, `POST …/search-by-document` | SKU `hotel_migration_pro` only. Password sealed. Tabs: New=`TO_SEND`, Waiting=Yeni/Gözlənilir, Confirmed=Aktiv, Rejected=İmtina + Bildiriş, Archive=Bitirilib/Ləğv/Aktiv deyil. In-house, not AZE. Poll is read-only inside the GMS window. ADR hotel-ereg-v2-portal |
| `/settings/migration` | `GET/PUT /api/migration/ereg/settings` | Org login, Address.Id, stay period, visit purpose, applicant, notification language, GMS window, poll interval, filing deadline (days + calendar/working; default 15 calendar days, Migration Code art. 21.2), portal page size. Upgrade banner when the SKU is off |
| `/migration` | `POST /api/migration/ereg/defer`, `POST /api/migration/ereg/send-queued`, `POST …/two-factor/resend` | Outside the saved window a timeout is informational. Defer and a failed send keep the queue. Batch send runs after one 2FA in the next window |
| Passport scan | `POST/GET /api/identity-scans` | Not the migration SKU. JPEG/WebP ≤5 MB under `mdm/identity-documents/`. MDM keeps passport history |
| `/settings/guest-modules` | `GET/PATCH /api/admin/guest-modules` | `onlineCheckInEnabled` and `clinicCapacityAlarmEnabled` default false. Threshold percent for the clinic alarm |
| `/fo/online-checkin` | — | Staff hint. Menu item only when the module is on |
| `/online-checkin/[token]` | `GET/POST /api/public/online-checkin/:token` | Public pre-arrival. Module off or bad token → 404. Staff link issue → 403 when off |
| Reservation card | `GET/POST /api/reservations/:id/online-checkin` | Status completed / expected. Document bytes are not stored |

Clinic alarm: executive cockpit stays quiet while `clinicCapacityAlarmEnabled` is false, including the previous hard block on sanatorium booking.
