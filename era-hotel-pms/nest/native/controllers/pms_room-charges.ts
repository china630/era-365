import { Controller, HttpCode, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { serialize } from '@/lib/serialize';
import { findRoomChargeByIdempotencyKey } from '@/lib/services/pms-bridge.service';
import { assertPosBridgeOrPermission } from '@/lib/pos-bridge-auth';
import { PERMISSIONS } from '@/lib/auth/permissions';


@Controller()
export class PmsRoomChargesController {
  @Get("api/pms/room-charges")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    await assertPosBridgeOrPermission({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() }, PERMISSIONS.FOLIO_READ);
    const url = requestUrl;
    const key =
      url.searchParams.get('externalTicketId') ??
      url.searchParams.get('idempotencyKey');
    if (!key) {
      throw new Error('externalTicketId or idempotencyKey query required');
    }
    const charge = await findRoomChargeByIdempotencyKey(key);
    if (!charge) {
      throw new Error('Room charge not found for idempotency key');
    }
    return serialize(charge);
    });
  }
}
