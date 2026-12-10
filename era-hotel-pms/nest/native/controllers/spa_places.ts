import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createSpaPlace, listSpaPlaces } from '@/lib/services/wave-b-master.service';
const schema = z.object({ code: z.string(), name: z.string(), capacity: z.number().int().optional() });

@Controller()
@UseGuards(HotelStaffGuard)
export class SpaPlacesController {
  @Get("api/spa/places")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.SPA_PLACES_READ);
    return serialize(await listSpaPlaces());
    });
  }

  @Post("api/spa/places")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.SPA_PLACES_WRITE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await createSpaPlace(body));
    });
  }
}
