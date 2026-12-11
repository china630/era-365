import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { holdCommissionLine, releaseCommissionHold } from '@/lib/services/agency-commission.service';
const schema = z
  .object({
    reason: z.string().optional(),
    release: z.boolean().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.release) return;
    if (!val.reason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Hold reason required',
        path: ['reason'],
      });
    }
  });

@Controller()
@UseGuards(HotelStaffGuard)
export class DistributionAgencyCommissionLinesIdHoldController {
  @Post("api/distribution/agency-commission/lines/:id/hold")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.AGENCY_COMMISSION_ADMIN);
    const { id } = httpReq.params;
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (body.release) {
      return serialize(await releaseCommissionHold(id));
    }
    return serialize(await holdCommissionLine(id, body.reason!.trim()));
    });
  }
}
