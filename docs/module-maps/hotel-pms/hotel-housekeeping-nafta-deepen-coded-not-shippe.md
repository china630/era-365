## hotel_housekeeping (Nafta deepen — coded, not SHIPPED)

| Route | API | Role |
|-------|-----|------|
| `/hk` | `GET /api/housekeeping/tasks`, `GET /api/housekeeping/sheet` | One-floor sheet. Maid in the title. Screen columns are the working set; PDF keeps the paper columns except the maid column |
| `/hk/service-tasks` | `GET/POST /api/service-tasks`, `POST /api/service-tasks/sync`, `GET /api/service-tasks/metrics`, checklist templates under `/api/service-tasks/templates` | Unified HK and engineering board (ADR D7). Adapter syncs active `HousekeepingTask` and `MaintenanceWorkOrder` rows. Photo proof is an `@era/storage` key. HOT-TASK-01 API/SCREEN. AC-HOT-TASK 🟡. Not SHIPPED |
| `/hk/rooms` | `GET /api/rooms`, `POST /api/housekeeping/condition` | Hotel-wide cleanliness board. Occupied door accepts Dirty/Pickup/Clean from HK; Inspected stays vacant-only |
| `/hk/maids` | `GET/POST /api/housekeeping/maids`, `GET /api/housekeeping/personnel` (CP picker: name, org unit, position) | Link CP employment; org-unit filter; `Name (position)`; change department; unlink (soft); hotel stores HK department and ƏG |
| `/hk/mobile` | sheet + `POST /api/housekeeping/outcome` + `POST /api/housekeeping/discrepancy` | Auto-select self when session name matches rotation; outcomes including İstəmədi; Skip/Sleep; empty CTA to rotation |
| `/hk/roster` | `GET/POST /api/housekeeping/roster` | Week filter; Propose PRIMARY / Accrue ƏG SECONDARY; E/L/N/OFF/ƏG cells. Type `WEEK_ZONE` in [ADR hotel-department-duty-schedules](../../adr/hotel/common/hotel-department-duty-schedules.md). **Primary home = Schedules** (not under HK staff) |
| `/schedules` | `GET /api/duty-schedules/catalog` | Hub: HK + reception + security + engineering |
| `/schedules/reception` `/schedules/security` | `GET/POST /api/duty-schedules/:dept/week` (+ copyPreviousWeek), binding, personnel, axes | `WEEK_POST`; in-cell assign; Workforce picker; one person ≠ two posts same day; draft/approve; UAT §34b open |
| `/schedules/engineering` | same APIs (`ENGINEERING`) | `WEEK_CREW`; crew zones; does not replace work orders |
| `/hk/rotation` | `GET/POST /api/housekeeping/rotation` | Date filter; Rotate PRIMARY; Swap in modal; pairs 2–11 on one grid |
| `/hk/laundry` | `GET/POST /api/housekeeping/laundry` | Wash/iron qty + price/sum preview; Accept → IN_PLANT; Delivered → folio `LAUNDRY`; void IN_PLANT on grid; prices from catalog (null = service not offered); express uses per-item express prices |
| `/settings/laundry-catalog` | `GET/POST/PATCH /api/housekeeping/laundry/catalog` | Laundry item catalog (az/ru/en names, wash/iron/express prices, active); seeds missing Nafta blank codes only |
| `/fo/laundry` | same API + Delivered/void | FO fallback grid + amount (express = per-item prices); Delivered or void IN_PLANT; no invent |
| `/hk/minibar` | `GET/POST /api/housekeeping/minibar`, `GET /api/housekeeping/finance-products` | Item card stores the Finance sellable sku. Guest folio sale, not the consumption line. Catalog/postings via view filter; add product + post modals; kit `DATA_TABLE_SHELL` |
| `/hk/consumption` | `GET/POST /api/housekeeping/consumption`, `DELETE /api/housekeeping/consumption/:id`, `POST /api/housekeeping/consumption/:id/reverse`, `GET /api/housekeeping/finance-products` | Open/closed lane filter; add sku+qty in modal; kit `DATA_TABLE_SHELL`; guest price 0. Closed-day reverse onto open day. Night audit day-document line. Linen schedule does not create it |
| `/hk/forecast` | `GET /api/housekeeping/forecast` | Load 1/7/14/30 days by floor; empty chrome |
| `/hk/discrepancy` | `GET/POST /api/housekeeping/discrepancy` | Date filter + one grid; create Skip/Sleep in modal; escalations when present |
| `/hk/closed-rooms` | `GET /api/housekeeping/closed-rooms`, `POST …/closed-rooms/:id/return` | One grid + kind filter (All/OOO/OOS); close in modal; return secondary |
| `/settings/policies#hk` | `GET/PUT /api/housekeeping/policy`; `POST /api/housekeeping/stay-linen` | Linen/deep every N. Stay linen override on reservation card Additional. `/settings/hk-policy` redirects here |
| `/settings/policies#laundry` | same `GET/PUT /api/housekeeping/policy` | Laundry intake ANY/WINDOW, closed days, due promise, express switch |
| Room axes | `Room.hkCondition`, `Room.inventoryStatus` | ADR hotel-housekeeping-nafta-ops. FO cannot PATCH cleanliness on `IN_HOUSE` (`OCCUPIED_HK_LOCKED`) |

Sidebar IA (URLs flat): floor work top-level; **HK staff** = maids → rotation (weekly roster lives under **Schedules**, last before Settings); **Minibar** = minibar + `/settings/stock` (not consumption); **Guest services** = laundry + lost & found. Secondary HK list tables use kit `DATA_TABLE_SHELL_CLASS` + `DATA_TABLE_*` (not bare `rounded` borders). Canon: [`doc/HK-NAFTA-OPS.md`](../../../doc/HK-NAFTA-OPS.md) · [`doc/MENU-IA-CANON.md`](../../../doc/MENU-IA-CANON.md).
