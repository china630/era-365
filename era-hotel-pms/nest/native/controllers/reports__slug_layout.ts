import { Controller, HttpException, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { getReportBySlug } from '@/lib/reports/catalog';
import { parseReportLangParam } from '@/lib/reports/locale';
import { isImplementedReportSlug } from '@/lib/services/reports';
import { queryReportLayout } from '@/lib/services/reports/report-output';


@Controller()
@UseGuards(HotelStaffGuard)
export class ReportsSlugLayoutController {
  @Get("api/reports/:slug/layout")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.REPORTS_READ);

    const { slug } = httpReq.params;
    const def = getReportBySlug(slug);
    if (!def) throw new HttpException({ error: `Unknown report: ${slug}` }, 404);

    if (!isImplementedReportSlug(slug)) {
      throw new HttpException({ error: `Report "${slug}" query not implemented` }, 501);
    }

    const url = requestUrl;
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    if (!from || !to) throw new HttpException({ error: 'Missing from/to query params' }, 400);

    const lang = parseReportLangParam({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() });
    if (!lang.ok) throw new HttpException({ error: lang.message }, 400);

    const dim = url.searchParams.get('dim') ?? undefined;
    const layout = await queryReportLayout(slug, from, to, lang.locale, dim ? { dim } : undefined);
    return { layout };
    });
  }

  @Get("api/reports/:slug")
  @HttpCode(200)
  get_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.REPORTS_READ);

    const { slug } = httpReq.params;
    const def = getReportBySlug(slug);
    if (!def) throw new HttpException({ error: `Unknown report: ${slug}` }, 404);

    if (!isImplementedReportSlug(slug)) {
      throw new HttpException({ error: `Report "${slug}" query not implemented` }, 501);
    }

    const url = requestUrl;
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    if (!from || !to) throw new HttpException({ error: 'Missing from/to query params' }, 400);

    const lang = parseReportLangParam({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() });
    if (!lang.ok) throw new HttpException({ error: lang.message }, 400);

    const dim = url.searchParams.get('dim') ?? undefined;
    const layout = await queryReportLayout(slug, from, to, lang.locale, dim ? { dim } : undefined);
    return { layout };
    });
  }
}
