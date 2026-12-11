import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { localizedNameFields } from '@/lib/catalog-label';
import { roomContentFields } from '@/lib/hotel-amenities';
import { serialize } from '@/lib/serialize';
import { createRoomType, listRoomTypes } from '@/lib/services/master-data.service';
import { assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { assertAnyPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const schema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  ...localizedNameFields,
  baseQuota: z.number().int().positive(),
  overbookAllowance: z.number().int().nonnegative().optional(),
  adultCapacity: z.number().int().optional(),
  standardAdults: z.number().int().min(1).max(10).optional(),
  childCapacity: z.number().int().optional(),
  ...roomContentFields,
});

@Controller()
@UseGuards(HotelStaffGuard)
export class MasterRoomTypesController {
  @Get("api/master/room-types")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertAnyPermission(session, [
      PERMISSIONS.ROOMS_ADMIN,
      PERMISSIONS.ROOM_TYPES_READ,
    ]);
    return serialize(await listRoomTypes());
    });
  }

  @Post("api/master/room-types")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertMasterDataWrite(session, PERMISSIONS.ROOMS_ADMIN);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await createRoomType(body));
    });
  }
}
