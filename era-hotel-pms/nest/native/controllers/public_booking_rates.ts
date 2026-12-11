import { Controller, HttpException, HttpCode, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent } from "../../bridge";
/**
 * Legacy B2C rates dump — not org-scoped.
 * Prefer GET /api/public/v1/availability with IBE publishable key.
 */

@Controller()
export class PublicBookingRatesController {
  @Get("api/public/booking/rates")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  throw new HttpException({
      error: 'GONE',
      message:
        'Use GET /api/public/v1/availability with Authorization: Bearer <ibePublishableKey>',
      widget: 'b2c_v2_bar',
    }, 410);
    });
  }
}
