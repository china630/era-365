import { Controller, HttpException, HttpCode, Get, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { withHotelPublicHttp, nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { getPosShiftStatus, reportPosShiftStatus } from '@/lib/services/pms-bridge.service';
import { assertPosBridgeOrPermission } from '@/lib/pos-bridge-auth';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { runInSatelliteTenant } from '@era/satellite-kit';
const putSchema = z.object({
  outletCode: z.string().min(1),
  shiftId: z.string().min(1),
  status: z.enum(['OPEN', 'CLOSED']),
  propertyCode: z.string().optional(),
  openedAt: z.string().optional(),
  closedAt: z.string().optional(),
});

@Controller()
export class PmsPosShiftStatusController {
  @Get("api/pms/pos-shift-status")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {


  
    const organizationId = await assertPosBridgeOrPermission({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() }, PERMISSIONS.NIGHT_AUDIT_RUN);
    return runInSatelliteTenant(organizationId, async () => serialize(await getPosShiftStatus()));
    });
  }

  @Put("api/pms/pos-shift-status")
  @HttpCode(204)
  async put_1(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {


  
    const bridgeOrg = await assertPosBridgeOrPermission({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() }, PERMISSIONS.NIGHT_AUDIT_RUN);
    const organizationId = nestHeader(httpReq, 'x-era-organization-id')?.trim() || bridgeOrg;
    if (!organizationId || organizationId === 'demo-org') {
      throw new HttpException({ error: 'organizationId required' }, 400);
    }
    return runInSatelliteTenant(organizationId, async () => {
      const body = putSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
      await reportPosShiftStatus({
        outletCode: body.outletCode,
        shiftId: body.shiftId,
        status: body.status,
        propertyCode: body.propertyCode,
        openedAt: body.openedAt,
        closedAt: body.closedAt,
      });
    });
    });
  }
}
