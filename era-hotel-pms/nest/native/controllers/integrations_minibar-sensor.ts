import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runInSatelliteTenant } from "@era/satellite-kit";
import { withHotelPublicHttp, nestHeader } from "../../bridge";
import { resolveUniqueRoomAcrossPool } from "@/lib/pool-tenant-resolve";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { ingestMinibarSensorEvent } from '@/lib/services/minibar-iot.service';
const schema = z.object({
  roomNumber: z.string().min(1),
  sensorId: z.string().optional(),
  itemCode: z.string().min(1),
  deltaQty: z.number().int().optional(),
  raw: z.record(z.unknown()).optional(),
});

function verifyWebhook(request: Request): boolean {
  const secret = process.env.MINIBAR_IOT_WEBHOOK_SECRET?.trim();
  if (!secret) return process.env.NODE_ENV !== 'production';
  return request.headers.get('x-minibar-secret') === secret;
}

@Controller()
export class IntegrationsMinibarSensorController {
  @Post("api/integrations/minibar-sensor")
  @HttpCode(201)
  async post_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {


  
    if (!verifyWebhook({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() })) {
      throw new HttpException({ error: 'Unauthorized' }, 401);
    }
    const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const roomHit = await resolveUniqueRoomAcrossPool(body.roomNumber);
    if (!roomHit) {
      throw new HttpException({ error: "Room not found" }, 404);
    }
    return serialize(
      await runInSatelliteTenant(roomHit.organizationId, async () => ingestMinibarSensorEvent(body)),
    );
    });
  }
}
