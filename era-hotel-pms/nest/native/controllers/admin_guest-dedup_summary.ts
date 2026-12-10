import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { getGuestDedupSummary, listDuplicateGroups } from '@/lib/services/guest-dedup.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminGuestDedupSummaryController {
  @Get("api/admin/guest-dedup/summary")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.REPORTS_READ);
    const [summary, groups] = await Promise.all([
      getGuestDedupSummary(),
      listDuplicateGroups(200),
    ]);
    const guestIds = new Set(groups.flatMap((group) => group.guestIds));
    return serialize({
        summary: {
          ...summary,
          suspectedDuplicateGroups: groups.length,
          suspectedDuplicateGuests: guestIds.size,
        },
        groups,
      });
  
    });
    }
}
