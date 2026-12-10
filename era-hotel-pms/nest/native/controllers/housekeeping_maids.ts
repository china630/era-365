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
import { assignTaskHousekeeper, createHousekeeper, deactivateHousekeeper, listHousekeepers, updateHousekeeperDepartment } from '@/lib/services/wave-b-master.service';
const createSchema = z.object({
  globalPersonId: z.string().uuid(),
  name: z.string().min(1),
  department: z.enum(['ROOMS', 'PUBLIC_AREA', 'LAUNDRY']).optional(),
});
const assignSchema = z.object({ taskId: z.string().uuid(), housekeeperId: z.string().uuid().nullable() });
const patchSchema = z.object({
  id: z.string().uuid(),
  department: z.enum(['ROOMS', 'PUBLIC_AREA', 'LAUNDRY']).optional(),
  active: z.literal(false).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingMaidsController {
  @Get("api/housekeeping/maids")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    return serialize(await listHousekeepers());
    });
  }

  @Post("api/housekeeping/maids")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
    if (body.taskId) {
      const parsed = assignSchema.parse(body);
      return serialize(await assignTaskHousekeeper(parsed.taskId, parsed.housekeeperId));
    }
    if (body.id && (body.department != null || body.active === false)) {
      const parsed = patchSchema.parse(body);
      if (parsed.active === false) {
        return serialize(await deactivateHousekeeper(parsed.id));
      }
      if (parsed.department) {
        return serialize(await updateHousekeeperDepartment(parsed.id, parsed.department));
      }
    }
    const parsed = createSchema.parse(body);
    return serialize(await createHousekeeper(parsed));
    });
  }
}
