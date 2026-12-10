import { Controller, HttpCode, Get, Patch, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createLostFound, listLostFound, updateLostFoundStatus } from '@/lib/services/wave-b-master.service';
const schema = z.object({
  foundDate: z.coerce.date(),
  location: z.string().min(1),
  description: z.string().min(1),
  roomNumber: z.string().max(32).optional(),
  photoData: z.string().max(1_600_000).optional(),
  guestId: z.string().uuid().optional(),
});

const statusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['OPEN', 'RETURNED', 'DISPOSED']),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingLostFoundController {
  @Get("api/housekeeping/lost-found")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const guestId = requestUrl.searchParams.get('guestId') ?? undefined;
    return serialize(await listLostFound(guestId));
    });
  }

  @Patch("api/housekeeping/lost-found")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = statusSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await updateLostFoundStatus(body.id, body.status));
    });
  }

  @Post("api/housekeeping/lost-found")
  @HttpCode(200)
  post_2(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (body.photoData && !body.photoData.startsWith('data:image/')) {
      body.photoData = undefined;
    }
    return serialize(await createLostFound(body));
    });
  }
}
