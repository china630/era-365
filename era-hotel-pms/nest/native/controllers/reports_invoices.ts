import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { listInvoiceReport } from '@/lib/services/invoice-report.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';


@Controller()
@UseGuards(HotelStaffGuard)
export class ReportsInvoicesController {
  @Get("api/reports/invoices")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.REPORTS_READ);
    const params = requestUrl.searchParams;
    const from = params.get('from');
    const to = params.get('to');
    const integrateOnly = params.get('integrateOnly') === '1';
    const rows = await listInvoiceReport({
      from: from ? new Date(from) : undefined,
      to: to ? new Date(`${to}T23:59:59.999Z`) : undefined,
      integrateOnly,
    });
    return serialize(rows);
    });
  }
}
