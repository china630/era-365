## hotel_banquets (H-BL-31)

| Route | API | Role |
|-------|-----|------|
| `/banquets` | `GET/POST /api/banquets` | BEO list + create |
| `/banquets/[id]` | tabs: lines, resources, staff, settlement | Event order detail |
| `/banquets/[id]/lines` | `POST /api/banquets/:id/lines` | Menu / AV / room rental lines; `kind` = active `EVENT_LINE_KIND` lookup (400 otherwise) |
| `/banquets/[id]/resources` | `POST /api/banquets/:id/resources` | Saloon / breakout calendar |
| `/banquets/[id]/staff` | `POST /api/banquets/:id/staff` | Staff assignments |
| `/banquets/[id]/settlement` | master folio planned vs actual | Settlement tab |
| `/banquets/calendar` | `GET /api/banquets/calendar` | Multi-saloon month view |
| `/banquets/reports/profitability` | `GET /api/reports/event-profitability` | Event P&L |

Cross-app: fb-pos tickets with `beoId` — extras only on event day; base package on PMS master folio.
