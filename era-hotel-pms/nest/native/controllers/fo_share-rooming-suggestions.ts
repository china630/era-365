import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { suggestShareDoors } from '@/lib/services/share-assignment.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const querySchema = z.object({
  reservationId: z.string().uuid(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FoShareRoomingSuggestionsController {
  @Get("api/fo/share-rooming-suggestions")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const url = requestUrl;
    const parsed = querySchema.parse({
      reservationId: url.searchParams.get('reservationId'),
      limit: url.searchParams.get('limit') ?? undefined,
    });
    const suggestions = await suggestShareDoors(parsed);
    return serialize(suggestions);
    });
  }
}
