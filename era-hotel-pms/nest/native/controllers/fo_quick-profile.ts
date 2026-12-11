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
import { createQuickAgency, createQuickCompany } from '@/lib/services/quick-profile.service';
const schema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('AGENCY'),
    name: z.string().trim().min(1).max(120),
    phone: z.string().trim().min(5).max(32),
  }),
  z.object({
    kind: z.literal('COMPANY'),
    name: z.string().trim().min(1).max(120),
    voen: z.string().trim().regex(/^\d{10}$/),
  }),
]);

@Controller()
@UseGuards(HotelStaffGuard)
export class FoQuickProfileController {
  @Post("api/fo/quick-profile")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const row =
      body.kind === 'AGENCY'
        ? await createQuickAgency({ name: body.name, phone: body.phone })
        : await createQuickCompany({ name: body.name, voen: body.voen });
    return serialize(row);
    });
  }
}
