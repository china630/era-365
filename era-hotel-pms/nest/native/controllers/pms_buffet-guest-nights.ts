import { Controller, HttpException, HttpCode, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { withHotelPublicHttp, nestHeader } from "../../bridge";
import { PERMISSIONS } from '@/lib/auth/permissions';
import { assertPosBridgeOrPermission } from '@/lib/pos-bridge-auth';
import { runInSatelliteTenant } from '@era/satellite-kit';
import { queryOccupancySeries } from '@/lib/services/reports/monthly-daily-analysis.report';
/**
 * S2S: daily pax series for F&B buffet guest-nights sync.
 * Uses occupancy series pax (adults+children), not stay-count guestNights.
 */

@Controller()
export class PmsBuffetGuestNightsController {
  @Get("api/pms/buffet-guest-nights")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    const request = {
      url: requestUrl.toString(),
      method: httpReq.method,
      nextUrl: requestUrl,
      headers: { get: (name: string) => nestHeader(httpReq, name) },
      json: async () => (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body),
      text: async () => (typeof (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body) === "string" ? (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body) : JSON.stringify((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body) ?? {})),
    };


  
    const organizationId = await assertPosBridgeOrPermission({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() }, PERMISSIONS.REPORTS_READ);
    return runInSatelliteTenant(organizationId, async () => {
      const url = request.nextUrl;
      const from = url.searchParams.get('from')?.trim() ?? '';
      const to = url.searchParams.get('to')?.trim() ?? '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
        throw new HttpException({ error: 'from and to (YYYY-MM-DD) are required', code: 'BAD_RANGE' }, 400);
      }
      if (from > to) {
        throw new HttpException({ error: 'from must be ≤ to', code: 'BAD_RANGE' }, 400);
      }

      const series = await queryOccupancySeries(from, to);
      return {
        from: series.from,
        to: series.to,
        days: series.days.map((d) => ({ date: d.date, pax: d.pax })),
      };
    });
    });
  }
}
