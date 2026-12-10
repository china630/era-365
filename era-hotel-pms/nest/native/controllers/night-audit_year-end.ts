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
import { getYearEndPreview, runYearEndAction } from '@/lib/services/night-audit-year-end.service';
const bodySchema = z.object({
  action: z.enum(['LAST_DAY', 'FIRST_DAY']),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class NightAuditYearEndController {
  @Get("api/night-audit/year-end")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.NIGHT_AUDIT_RUN);
    return serialize(await getYearEndPreview());
    });
  }

  @Post("api/night-audit/year-end")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.NIGHT_AUDIT_RUN);
    const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    // Honest staged response (200): menu is live, posting not enabled yet.
    return serialize(await runYearEndAction(body.action, session?.sub));
    });
  }
}
