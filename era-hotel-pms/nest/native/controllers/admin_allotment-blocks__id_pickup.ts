import { Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { pickupAllotmentBlock } from '@/lib/services/allotment-block-pickup.service';
import { assertMasterDataWrite } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';

const schema = z.object({
  bookingCode: z.string().min(1).max(32),
  bookingName: z.string().optional(),
  guestId: z.string().uuid(),
  folioMode: z.enum(['INDIVIDUAL', 'MASTER', 'SPLIT']).optional(),
  paymentMethod: z.enum(['CASH', 'CARD', 'COMPANY_ACCOUNT', 'LOYALTY_POINTS']).optional(),
  quantities: z.record(z.string().uuid(), z.number().int().nonnegative()).optional(),
});

type Ctx = { params: Promise<{ id: string }> };


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminAllotmentBlocksIdPickupController {
  @Post("api/admin/allotment-blocks/:id/pickup")
  @HttpCode(201)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertMasterDataWrite(session, PERMISSIONS.ALLOTMENT_ADMIN);
    await requireHotelModule('hotel_distribution', session.organizationId);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    const result = await pickupAllotmentBlock({
      allotmentBlockId: id,
      ...body,
      audit: { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
    });
    return serialize(result);
  
    });
    }
}
