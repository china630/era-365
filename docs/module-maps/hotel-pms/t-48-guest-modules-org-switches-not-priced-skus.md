## T-48 guest modules (org switches, not priced SKUs)

| Route | API | Notes |
|-------|-----|-------|
| `/migration` | `POST /api/migration/gms/otp/request`, `POST …/otp/confirm`, `GET …/gms/session`, `POST /api/migration/:id/gms/submit`, `GET …/gms/status`, `POST …/gms/resend` | GMS email-OTP. Code is hashed, portal token is sealed. Phases AWAITING / SENT / REGISTERED / ERROR |
| `/settings/guest-modules` | `GET/PATCH /api/admin/guest-modules` | `onlineCheckInEnabled` and `clinicCapacityAlarmEnabled` default false. Threshold percent for the clinic alarm |
| `/fo/online-checkin` | — | Staff hint. Menu item only when the module is on |
| `/online-checkin/[token]` | `GET/POST /api/public/online-checkin/:token` | Public pre-arrival. Module off or bad token → 404. Staff link issue → 403 when off |
| Reservation card | `GET/POST /api/reservations/:id/online-checkin` | Status completed / expected. Document bytes are not stored |

Clinic alarm: executive cockpit stays quiet while `clinicCapacityAlarmEnabled` is false, including the previous hard block on sanatorium booking.
