import { Controller, HttpException, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { requireHotelModule } from '@/lib/hotel-module-gate';
import { updateServiceRequestStatus } from '@/lib/services/service-work-order.service';
const patchSchema = z.object({
  status: z.enum(['IN_PROGRESS', 'DONE', 'CANCELLED']),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ServiceRequestsIdController {
  @Patch("api/service/requests/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    if (!session) throw new HttpException({ error: 'Unauthorized' }, 401);
    await requireHotelModule('hotel_service', session.organizationId);
    const { id } = httpReq.params;
    const body = patchSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const row = await updateServiceRequestStatus(id, body.status);
    return row;
    });
  }
}
