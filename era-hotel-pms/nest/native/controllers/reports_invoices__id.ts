import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { setInvoiceIntegrateFlag } from '@/lib/services/invoice-report.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
const patchSchema = z.object({
  integrateToAccounting: z.boolean(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ReportsInvoicesIdController {
  @Patch("api/reports/invoices/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
    const { id } = httpReq.params;
    const body = patchSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const updated = await setInvoiceIntegrateFlag(id, body.integrateToAccounting);
    return serialize(updated);
    });
  }
}
