import { Controller, HttpException, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { getReportBySlug } from '@/lib/reports/catalog';
import { resolveNightAuditPackSlugs } from '@/lib/reports/night-audit-pack';


@Controller()
@UseGuards(HotelStaffGuard)
export class ReportsPackController {
  @Get("api/reports/pack")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.REPORTS_READ);

    const url = requestUrl;
    const businessDate = url.searchParams.get('businessDate');
    if (!businessDate) throw new HttpException({ error: 'Missing businessDate query param' }, 400);

    const slugs = await resolveNightAuditPackSlugs();
    const reports = slugs
      .map((slug, i) => {
        const def = getReportBySlug(slug);
        return def ? { slug, titleKey: def.titleKey, packOrder: i + 1 } : null;
      })
      .filter(Boolean);

    return { businessDate, reports };
    });
  }
}
