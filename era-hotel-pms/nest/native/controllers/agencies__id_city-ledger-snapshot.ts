import { Controller, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { dispatchCityLedgerSnapshot } from '@/lib/integration/event-dispatcher';
import { recordHotelAudit } from '@/lib/satellite-audit';
import { todayBakuYmd } from '@era/satellite-kit/time';
import { getLastCityLedgerSnapshotAudit } from '@/lib/services/city-ledger-gate.service';
const postSchema = z.object({
  asOfDate: z.string().min(8).optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class AgenciesIdCityLedgerSnapshotController {
  @Get("api/agencies/:id/city-ledger-snapshot")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_READ);
    const { id } = httpReq.params;
    const last = await getLastCityLedgerSnapshotAudit(id);
    return {
      agencyId: id,
      lastSnapshot: last
        ? {
            at: last.createdAt,
            action: last.action,
            changes: last.changesJson ? JSON.parse(last.changesJson) : null,
          }
        : null,
      financeSalesInvoicesUrl: process.env.NEXT_PUBLIC_FINANCE_WEB_URL
        ? `${process.env.NEXT_PUBLIC_FINANCE_WEB_URL.replace(/\/$/, '')}/sales/invoices`
        : null,
    };
    });
  }

  @Post("api/agencies/:id/city-ledger-snapshot")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const { id } = httpReq.params;
    const body = postSchema.parse(((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body) ?? {}));
    const asOfDate = body.asOfDate ?? todayBakuYmd();
    const result = await dispatchCityLedgerSnapshot(id, asOfDate);
    await recordHotelAudit(
      { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
      'CityLedgerSnapshot',
      id,
      'PUSH',
      { asOfDate, result },
    );
    return { ok: true, asOfDate, result };
    });
  }
}
