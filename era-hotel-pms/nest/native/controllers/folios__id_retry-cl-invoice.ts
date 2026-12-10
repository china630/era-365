import { Controller, HttpException, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { todayBakuYmd } from '@era/satellite-kit/time';
import { handoffPendingCityLedger } from '@/lib/services/city-ledger-night-handoff.service';
import { getFolioCityLedgerRetryMeta } from '@/lib/services/folio.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';


@Controller()
@UseGuards(HotelStaffGuard)
export class FoliosIdRetryClInvoiceController {
  @Post("api/folios/:id/retry-cl-invoice")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const { id } = httpReq.params;
    const folio = await getFolioCityLedgerRetryMeta(id);
    if (!folio) {
      throw new HttpException({ error: 'Folio not found', code: 'NOT_FOUND' }, 404);
    }
    if (folio.type !== 'AGENCY' && folio.type !== 'COMPANY') {
      throw new HttpException({ error: 'Only agency or company folios can retry City Ledger invoice', code: 'INVALID_FOLIO' }, 409);
    }
    if (folio.status !== 'PENDING_AR') {
      throw new HttpException({ error: 'Folio is not waiting for the night City Ledger handoff', code: 'INVALID_STATUS' }, 409);
    }

    const lines = await handoffPendingCityLedger(todayBakuYmd(), folio.id);
    const failed = lines.find((line) => line.level === 'exception');
    if (failed) {
      throw new HttpException({ error: failed.message, code: 'CL_CARD_MISSING' }, 409);
    }
    return serialize({ folioId: folio.id, status: 'TRANSFERRED_AR', lines });
    });
  }
}
