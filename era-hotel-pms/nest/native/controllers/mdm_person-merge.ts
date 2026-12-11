import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { mergePersonRecords } from '@era/satellite-kit';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { linkGuestGlobalPerson } from '@/lib/services/guest.service';
const schema = z.object({
  guestId: z.string(),
  sourcePersonId: z.string().uuid(),
  targetPersonId: z.string().uuid(),
  fin: z.string().trim().min(7),
  fullName: z.string().trim().min(1),
  nationality: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class MdmPersonMergeController {
  @Post("api/mdm/person-merge")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const merged = await mergePersonRecords(body.sourcePersonId, body.targetPersonId);
    if (!merged.globalPersonId) {
      throw new Error('MDM merge failed');
    }
    return await linkGuestGlobalPerson(body.guestId, merged.globalPersonId);
    });
  }
}
