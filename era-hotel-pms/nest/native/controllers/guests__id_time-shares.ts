import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createGuestTimeShare, listGuestTimeShares } from '@/lib/services/guest-aux.service';

const schema = z.object({
  contractNo: z.string(),
  unitCode: z.string().optional(),
  weekNo: z.number().int().optional(),
  status: z.string().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class GuestsIdTimeSharesController {
  @Get("api/guests/:id/time-shares")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_READ);
    const { id } = httpReq.params;
    return serialize(await listGuestTimeShares(id));
  
    });
    }

  @Post("api/guests/:id/time-shares")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    return serialize(await createGuestTimeShare(id, body));
  
    });
    }
}
