## hotel_agency_portal (HOT-AGP)

| Route | API | Role |
|-------|-----|------|
| Orchestrator `/agency/login` | CP agency account + grants | Password login + property picker |
| Hotel `/agency/*` | `POST /api/auth/agency-sso/exchange`, `/api/agency/*` | Extranet after agency SSO (`era_agency_session`); routes read it with `requireAgencyPortalSession` (agency session org + `hotel_agency_portal` for that org) |
| `/fo/agency-inbox` | `GET/POST /api/fo/agency-inbox` | Staff confirm/decline OPTION (hotel_core + portal SKU) |
| Travel agency invite | `POST /api/admin/travel-agencies/:id/portal-invite` | SatAdmin; requires VÖEN + `hotel_agency_portal` |

See ADR [`docs/adr/hotel/cashier/hotel-agency-portal.md`](../../adr/hotel/cashier/hotel-agency-portal.md).
