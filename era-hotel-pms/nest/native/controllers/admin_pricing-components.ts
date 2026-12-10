import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertMasterDataRead } from '@/lib/auth/master-data-guard';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listPricingComponents, recommendedBoardAddOns } from '@/lib/services/pricing-components.service';

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminPricingComponentsController {
  @Get("api/admin/pricing-components")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertMasterDataRead(session, PERMISSIONS.PRICING_ADMIN);
    const asOfParam = requestUrl.searchParams.get('asOf');
    const asOf = asOfParam ? new Date(asOfParam) : undefined;
    const [components, recommended] = await Promise.all([
      listPricingComponents(asOf),
      recommendedBoardAddOns(asOf),
    ]);
    return serialize({ components, recommended });
  
    });
    }
}
