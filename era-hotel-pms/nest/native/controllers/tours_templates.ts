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
import { requireHotelModule } from '@/lib/hotel-module-gate';
import { createTourTemplate, listTourTemplates } from '@/lib/services/tour.service';
const bodySchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  defaultAgenda: z.string().optional(),
  defaultPickup: z.string().optional(),
  defaultReturn: z.string().optional(),
  defaultCapacity: z.number().int().positive().optional(),
  defaultPrice: z.number().nonnegative(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ToursTemplatesController {
  @Get("api/tours/templates")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.TOURS_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    return serialize(await listTourTemplates(false));
    });
  }

  @Post("api/tours/templates")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.TOURS_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await createTourTemplate(body));
    });
  }
}
