import { Controller, HttpException, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { listDispatchRequests, listDispatchVehicles, createDispatchRequest, assignDispatchRequest, completeDispatchRequest } from '@/lib/services/dispatch.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const createSchema = z.object({
  guestId: z.string().uuid().optional(),
  fromLabel: z.string().min(1),
  toLabel: z.string().min(1),
  notes: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class DispatchController {
  @Get("api/dispatch")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.DISPATCH_READ);
    const [requests, vehicles] = await Promise.all([
      listDispatchRequests(),
      listDispatchVehicles(),
    ]);
    return serialize({ requests, vehicles });
    });
  }

  @Post("api/dispatch")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.DISPATCH_WRITE);
    const body = (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
    if (body.action === 'assign') {
      return serialize(await assignDispatchRequest(body.id, body.vehicleId));
    }
    if (body.action === 'complete') {
      return serialize(await completeDispatchRequest(body.id));
    }
    throw new HttpException(serialize(await createDispatchRequest(createSchema.parse(body))), 201);
    });
  }
}
