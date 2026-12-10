import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { listUnsettledDepartures } from '@/lib/services/unsettled-departures.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const querySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  status: z.enum(['PENDING', 'INVOICED', 'SETTLED', 'ALL']).optional(),
  q: z.string().optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class FrontCashUnsettledDeparturesController {
  @Get("api/front-cash/unsettled-departures")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.FOLIO_READ);
    const url = requestUrl;
    const parsed = querySchema.parse(Object.fromEntries(url.searchParams.entries()));
    const result = await listUnsettledDepartures(parsed);
    return serialize(result);
    });
  }
}
