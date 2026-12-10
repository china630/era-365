import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { setHousekeepingCondition } from '@/lib/services/room.service';
import { assertAnyPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { sessionHasHotelPermission } from '@/lib/auth/permission-check';
import type { RoomHkCondition } from '@prisma/client';
const schema = z.object({
  roomId: z.string().uuid(),
  hkCondition: z.enum(['DIRTY', 'PICKUP', 'CLEAN', 'INSPECTED']),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class HousekeepingConditionController {
  @Post("api/housekeeping/condition")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertAnyPermission(session, [PERMISSIONS.HOUSEKEEPING_MANAGE, PERMISSIONS.ROOMS_STATUS]);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const allowOccupiedHk = sessionHasHotelPermission(
      {
        login: session.login,
        email: session.email,
        role: session.role,
        permissions: session.permissions,
        isOwner: session.isOwner,
      },
      PERMISSIONS.HOUSEKEEPING_MANAGE,
    );
    const updated = await setHousekeepingCondition(
      body.roomId,
      body.hkCondition as RoomHkCondition,
      { userId: session.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
      allowOccupiedHk,
    );
    return serialize(updated);
    });
  }
}
