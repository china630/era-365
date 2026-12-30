import { Controller, HttpCode, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { withHotelPublicHttp, nestHeader } from "../../bridge";
import { serialize } from '@/lib/serialize';
import { listInHouseGuests } from '@/lib/services/pms-bridge.service';
import { assertPosBridgeOrPermission } from '@/lib/pos-bridge-auth';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { runInSatelliteTenant } from '@era/satellite-kit';


@Controller()
export class PmsInHouseController {
  @Get("api/pms/in-house")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    const organizationId = await assertPosBridgeOrPermission({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() }, PERMISSIONS.RESERVATIONS_READ);
    return runInSatelliteTenant(organizationId, async () => {
      const url = requestUrl;
      const query = url.searchParams.get('query') ?? undefined;
      const roomNumber = url.searchParams.get('roomNumber') ?? undefined;
      const limit = url.searchParams.get('limit');
      const guests = await listInHouseGuests({
        query,
        roomNumber,
        limit: limit ? parseInt(limit, 10) : undefined,
      });
      return serialize(guests);
    });
    });
  }
}
