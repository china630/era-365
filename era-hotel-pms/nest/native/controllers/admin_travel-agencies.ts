import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listTravelAgencies, upsertTravelAgency } from '@/lib/services/wave-b-master.service';

const schema = z.object({
  id: z.string().uuid().optional(),
  code: z.string().min(1),
  name: z.string().min(1),
  voen: z.string().optional(),
  commissionPercent: z.number().optional(),
  settlementMode: z.enum(['PREPAID', 'POSTPAID']).optional(),
  creditLimitAzn: z.number().nonnegative().nullable().optional(),
  paymentTermsDays: z.number().int().nonnegative().nullable().optional(),
  active: z.boolean().optional(),
  medicalPackageCode: z.string().trim().max(40).nullable().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminTravelAgenciesController {
  @Get("api/admin/travel-agencies")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.PARTIES_MANAGE);
    return serialize(await listTravelAgencies());
  
    });
    }

  @Post("api/admin/travel-agencies")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.PARTIES_MANAGE);
    const body = schema.parse(httpReq.body);
    return serialize(await upsertTravelAgency(body));
  
    });
    }
}
