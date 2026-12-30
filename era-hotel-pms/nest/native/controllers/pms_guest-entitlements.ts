import { Controller, HttpCode, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { withHotelPublicHttp, nestHeader } from "../../bridge";
import { serialize } from '@/lib/serialize';
import { getGuestEntitlements } from '@/lib/services/guest-entitlements.service';
import { assertPosBridgeOrPermission } from '@/lib/pos-bridge-auth';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { runInSatelliteTenant } from '@era/satellite-kit';


@Controller()
export class PmsGuestEntitlementsController {
  @Get("api/pms/guest-entitlements")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    const organizationId = await assertPosBridgeOrPermission({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() }, PERMISSIONS.RESERVATIONS_READ);
    return runInSatelliteTenant(organizationId, async () => {
      const params = requestUrl.searchParams;
      const entitlements = await getGuestEntitlements({
        roomNumber: params.get('roomNumber') ?? undefined,
        reservationId: params.get('reservationId') ?? undefined,
      });
      if (!entitlements) {
        return { found: false };
      }
      return serialize({ found: true, ...entitlements });
    });
    });
  }
}
