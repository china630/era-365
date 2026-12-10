import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { dismissDuplicateGroup } from '@/lib/services/guest-dedup.service';

const schema = z.object({
  guestIds: z.array(z.string().min(1)).min(2),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminGuestDedupDismissController {
  @Post("api/admin/guest-dedup/dismiss")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const body = schema.parse(httpReq.body);
    await dismissDuplicateGroup(body.guestIds);
    return { ok: true };
  
    });
    }
}
