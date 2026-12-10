import { Controller, HttpCode, Get, Req, UseGuards, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader, sendBytes, sendJson } from "../../bridge";
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { getReportBySlug } from '@/lib/reports/catalog';
import { parseReportLangParam, reportFileName } from '@/lib/reports/locale';
import { reportPdfT } from '@/lib/reports/pdf-i18n';
import { isImplementedReportSlug } from '@/lib/services/reports';
import { renderLayoutPdf } from '@/lib/services/reports/pdf-renderers';
import { queryReportLayout, reportPeriodLabel } from '@/lib/services/reports/report-output';
import { getReportLetterhead } from '@/lib/services/hotel-letterhead.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class ReportsSlugPdfController {
  @Get("api/reports/:slug/pdf")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.REPORTS_READ);

    const { slug } = httpReq.params;
    const def = getReportBySlug(slug);
    if (!def) return sendJson(httpRes, { error: `Unknown report: ${slug}` }, 404);

    if (!isImplementedReportSlug(slug)) {
      return sendJson(httpRes, { error: `Report "${slug}" is not implemented` }, 501);
    }

    const url = requestUrl;
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    if (!from || !to) return sendJson(httpRes, { error: 'Missing from/to query params' }, 400);

    const lang = parseReportLangParam({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() });
    if (!lang.ok) return sendJson(httpRes, { error: lang.message }, 400);

    const dim = url.searchParams.get('dim') ?? undefined;
    const [layout, letterhead] = await Promise.all([
      queryReportLayout(slug, from, to, lang.locale, dim ? { dim } : undefined),
      getReportLetterhead(),
    ]);

    const t = reportPdfT(lang.locale);
    const buffer = await renderLayoutPdf(layout, {
      propertyName: letterhead.name || 'Hotel',
      letterhead,
      locale: lang.locale,
      title: t(def.titleKey),
      subtitle: reportPeriodLabel(from, to),
      t,
    });

    return sendBytes(httpRes, Buffer.from(buffer), {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${reportFileName(slug, lang.locale, from, 'pdf')}"`,
    });
    });
  }
}
