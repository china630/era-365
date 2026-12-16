## T-51 open API and webhooks

| Route | API | Notes |
|-------|-----|-------|
| `/settings/open-api` | `GET/POST /api/admin/open-api/keys`, `POST …/keys/:id/revoke`, `GET/POST /api/admin/open-api/webhooks`, `PATCH/DELETE …/webhooks/:id`, `POST …/rotate-secret`, `POST …/test`, `GET /api/admin/open-api/deliveries`, `POST …/deliveries/:id/retry` | Staff `SCREEN_SETTINGS`. Raw API key and signing secret are returned once. Stored as SHA-256 (`keyHash`) or a sealed box (`secretEncrypted`) |
| Partner | `GET /api/open/v1/buildings`, `GET …/rooms`, `GET …/availability`, `GET …/reservations`, `GET …/reservations/:id`, `GET …/keycards`, `POST …/keycards/ack`, `GET …/openapi.json` | `Authorization: Bearer` or `X-API-Key`. Scope per route. Rate limit. A staff cookie is refused. `openapi.json` needs any active key |
| Drain | `POST /api/cron/hotel-webhooks-drain` | `HOTEL_CRON_SECRET`, module `hotel_core`. In-process timer every 20s. Backoff, then `DEAD` after 8 attempts. Headers `X-ERA-Signature`, `X-ERA-Event`, `X-ERA-Delivery-Id`, `X-ERA-Timestamp` |

Events: `reservation.created`, `reservation.updated`, `reservation.cancelled`, `reservation.checked_in` (keycard ISSUE), `reservation.checked_out` (REVOKE), `reservation.room_changed` (RECODE), `room.status_changed`, `building.status_changed` (product OOD is inventory OOO), `webhook.test`. `OTEL KİLİT v4.4.7:ME` is a consumer of this contract, not a certified adapter. Locks stay STUB. HOT-OPEN-01 is API/SCREEN. AC-HOT-OPEN stays 🟡.
