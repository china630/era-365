import { Controller, HttpException, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { fetchVoenPreviewFromRequest } from "@era/satellite-kit";


@Controller()
@UseGuards(HotelStaffGuard)
export class CounterpartiesVoenPreviewController {
  @Get("api/counterparties/voen-preview")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    if (!(session)) throw new HttpException({ error: "Unauthorized" }, 401);
    const result = await fetchVoenPreviewFromRequest({
      url: new URL(httpReq.originalUrl ?? httpReq.url ?? '/', 'http://127.0.0.1').toString(),
      headers: { get: (name: string) => nestHeader(httpReq, name) },
    } as Request);
    return result;
    });
  }
}
