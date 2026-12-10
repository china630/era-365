import { Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { GuestDedupNeedsPersonMerge, mergeGuestCards } from '@/lib/services/guest-merge.service';

const schema = z.object({
  survivorId: z.string().min(1),
  duplicateIds: z.array(z.string().min(1)).min(1),
  confirmPersonMerge: z.boolean().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminGuestDedupMergeController {
  @Post("api/admin/guest-dedup/merge")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  try {
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const body = schema.parse(httpReq.body);
    const result = await mergeGuestCards(body);
    return result;
  } catch (err) {
    if (err instanceof GuestDedupNeedsPersonMerge) {
      throw new HttpException({ error: err.message, needsPersonMerge: true }, 409);
    }
    throw err;
  }

    });
    }
}
