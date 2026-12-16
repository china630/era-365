## T-49 buildings, room content, website builder

| Route | API | Notes |
|-------|-----|-------|
| `/settings/buildings` | `GET/POST /api/admin/buildings`, `GET/PATCH/DELETE /api/admin/buildings/:id`, `PATCH …/:id/status` | `HotelBuilding`. Service status `ACTIVE` / `OOS` / `OOO` (product OOD is room inventory `OOO`). Status change cascades rooms in one transaction. Occupied stays keep cleanliness and are returned in `occupied`. Manual OOS/OOO without `heldByBuildingId` is skipped. `ACTIVE` restores only doors this building closed. Channex ARI outbox is scheduled for the affected room types. Vacant closed doors reduce channel availability |
| `/settings/master-data` | room type and room writes | Description (base + az/ru/en), amenity flags plus custom tags, photo URLs, optional `buildingId` on the category and the door. Chessboard filters by building |
| `/settings/guest-modules` | `PATCH /api/admin/guest-modules` | `hotelWebsiteBuilderEnabled` default false. First enable seeds `HotelWebsiteConfig` from the hotel profile |
| `/settings/website-builder` | `GET/PATCH /api/admin/website` | Hidden in the menu while the module is off. Direct open shows the enable action. 403 `HOTEL_SITE_DISABLED` while off |
| `/site/[slug]` | `GET /api/public/site/:slug`, `GET …/rooms/:roomTypeId`, `GET …/search`, `POST …/book` | Public. 404 `HOTEL_SITE_NOT_FOUND` unless the module and `enabled` are both on. Search uses channel availability, vacant closed doors, and stay restrictions (min stay, CTA, CTD, stop sell). A closed building returns `buildingClosed`. Booking reuses the IBE path or redirects to the configured OTA URL |
