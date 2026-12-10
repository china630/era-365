import { Controller, HttpException, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { lookupGlobalPersonByFin, resolvePersonIdentity } from '@era/satellite-kit';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { buildMdmPersonLookupBody } from '@/lib/mdm-person-lookup-body';
const schema = z
  .object({
    fin: z.string().trim().optional(),
    passport: z.string().trim().optional(),
    issuingCountry: z.string().trim().optional(),
    firstName: z.string().trim().optional(),
    middleName: z.string().trim().optional(),
    lastName: z.string().trim().optional(),
    fullName: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    nationality: z.string().trim().optional(),
  })
  .refine(
    (d) =>
      Boolean(d.fullName?.trim()) ||
      Boolean(d.firstName?.trim() && d.lastName?.trim()),
    { message: 'fullName or firstName+lastName required' },
  );

@Controller()
@UseGuards(HotelStaffGuard)
export class MdmPersonLookupController {
  @Post("api/mdm/person-lookup")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const parsed = schema.safeParse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    if (!parsed.success) {
      throw new HttpException({ error: parsed.error.issues[0]?.message ?? 'Invalid body' }, 400);
    }
    const body = parsed.data;
    if (body.fin) {
      const result = await lookupGlobalPersonByFin(body.fin);
      if (result.globalPersonId) return result;
    }
    const resolveBody = buildMdmPersonLookupBody(body);
    const resolved = await resolvePersonIdentity(resolveBody);
    return {
      globalPersonId: resolved.globalPersonId,
      masked: false,
    };
    });
  }
}
