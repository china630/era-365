import { Controller, HttpCode, Get, Patch, Req, UseGuards } from "@nestjs/common";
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
import { getTourOpsPolicy, saveTourOpsPolicy } from '@/lib/services/tour-ops-policy.service';
const patchSchema = z.object({
  chargeMode: z.enum(['CHARGE_ON_BOARDING', 'CHARGE_ON_ADD']).optional(),
  boardingCloseMode: z.enum(['MANUAL', 'AUTO_CUTOFF']).optional(),
  autoCutoffMinutesBeforePickup: z.number().int().positive().nullable().optional(),
  allowOverbook: z.boolean().optional(),
  dropUnboardedOnClose: z.boolean().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ToursPolicyController {
  @Get("api/tours/policy")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.TOURS_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    return serialize(await getTourOpsPolicy(session.organizationId));
    });
  }

  @Patch("api/tours/policy")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.TOURS_WRITE);
    await requireHotelModule('hotel_transfers', session.organizationId);
    const body = patchSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await saveTourOpsPolicy(body, session.organizationId));
    });
  }
}
