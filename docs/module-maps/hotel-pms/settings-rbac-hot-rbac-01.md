## Settings / RBAC (HOT-RBAC-01)

| Route | API | Notes |
|-------|-----|-------|
| `/admin/audit` | `GET /api/admin/audit?entityType&entityId&action&dateFrom&dateTo&userId` | SatAdmin mutation audit (`api:reports.read` / `screen:reports` — **not** `SCREEN_ADMIN`). Layer A `HTTP_MUTATION` + Layer B. UAT open — not SHIPPED. ADR era-mutation-audit-standard |
| `/admin/links` | `GET/PATCH /api/admin/links` → CP `/v1/internal/channels` | Integration channels vitrine (money routing + inbound ACCEPTOR disable). CP-CHANNELS-01; UAT open |
| `/settings/access` | `GET/POST /api/admin/roles`, `GET/PATCH …/[code]/permissions`, `PATCH/DELETE …/[code]`, `POST /api/auth/session/refresh-permissions`, `GET /api/internal/v1/workforce/roles` | Role×permission matrix plus a searchable extra-action field. `api:reservations.agency_pick` and `api:reservations.company_pick` open the booking name lists without `api:reports.read`. `admin:access_manage`; system seed `ensureSystemHotelRoles`; role code+name pushed to CP catalog (ADR cp-workforce-satellite-role-catalog) |
| `/settings/users` | `GET/POST /api/admin/users`, `PATCH …/[id]` | Local logins; workforce (`cpEmploymentId`) name and password stay on provision. Position is `User.positionTitle` |
| `/settings/logins` | `GET /api/admin/user-logins?q&from&to` | Successful staff and SSO sign-ins (`UserLogin`). `q` matches login, name, or IP; `from`/`to` are Asia/Baku days (swapped if reversed) |
| `/settings/integration` | integration settings API | `?view=events` outbound, `?view=gl` revenue→GL + system role per code (`PUT /api/master/revenue-gl-mappings` `{ revenueCodeId, glAccountCode?, systemRole? }`; active flag via `PATCH /api/master/revenue-codes/:id` `{ active }`; `RevenueCode.allowManualCharge` / `allowManualPayment` gate Extra charge / prepay pickers; roles in `src/lib/revenue-code-match.ts`, lookup `requireRevenueCodeByRole` / `findRevenueCodeByCode` in `src/lib/revenue-code-token.ts`), `?view=journal` outbound journal (external ERP webhook, default off). |
| `/settings/import` | `GET/POST /api/import*` | `api:import.elektraweb` ∩ `hotel_migration_pro` (not role-name allowlist) |
| Elektraweb bridge | `/api/integrations/elektraweb-bridge/*` | Staff: DB grant `api:integration.elektraweb_bridge` ∩ policy; S2S `role=bridge` |
| `/settings/ops-wipe` | `GET/POST /api/admin/ops-wipe` | Platform super-admin only (`PLATFORM_SUPER_ADMIN_EMAILS`); session org only; checkboxes, unchecking a child clears parents it references (server reapplies); confirm `WIPE` deletes the checked rows. CLI `scripts/ops/wipe-hotel-ops-transactional.ts` calls the same service with no selection and wipes the whole bucket. Keeps master data; audit `OpsWipe` |
| Role clone / matrix Save | `POST /api/admin/roles`, `PATCH …/permissions` | Stamp `permissionCatalogVersion` so ensure does not restore stripped Wave-1 keys |
| Staff `/login` / SSO | JWT `permissions[]`; ensure system roles + `permissionCatalogVersion`=3 (`screen:*` + `api:*`) | Hotel_Admin does **not** bypass matrix; page middleware fail-closed inventory |

**Page map:** `src/lib/auth/page-route-permissions.ts` — every staff `app/**/page.tsx` must map (test: `hotel-page-route-inventory.spec.ts`).
