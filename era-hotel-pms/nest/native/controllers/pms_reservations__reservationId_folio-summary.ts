import { Controller, HttpCode, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { serialize } from '@/lib/serialize';
import { getFolioSummaryForPos } from '@/lib/services/pms-bridge.service';
import { assertPosBridgeOrPermission } from '@/lib/pos-bridge-auth';
import { PERMISSIONS } from '@/lib/auth/permissions';


@Controller()
export class PmsReservationsReservationIdFolioSummaryController {
  @Get("api/pms/reservations/:reservationId/folio-summary")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  
    await assertPosBridgeOrPermission({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() }, PERMISSIONS.FOLIO_READ);
    const { reservationId } = httpReq.params;
    return serialize(await getFolioSummaryForPos(reservationId));
    });
  }
}
