import { Controller, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { withHotelPublicHttp, nestHeader } from "../../bridge";
import { z } from "zod";
import { authenticateBridgeRequest } from "@/lib/integration/elektraweb-bridge/auth";
import { runInSatelliteTenant } from "@era/satellite-kit";
import { ackElektrawebOutbox } from "@/lib/integration/elektraweb-bridge/outbox.service";
const schema = z.object({
  ok: z.boolean(),
  elektrawebLineId: z.string().optional().nullable(),
  error: z.string().optional().nullable(),
});

@Controller()
export class IntegrationsElektrawebBridgeOutboxIdAckController {
  @Post("api/integrations/elektraweb-bridge/outbox/:id/ack")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {


  
    const auth = await authenticateBridgeRequest({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() });
    return runInSatelliteTenant(auth.organizationId, async () => {
      const { id } = httpReq.params;
      const body = schema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
      const row = await ackElektrawebOutbox({
        organizationId: auth.organizationId,
        id,
        ok: body.ok,
        elektrawebLineId: body.elektrawebLineId,
        error: body.error,
      });
      return { id: row.id, status: row.status, organizationId: auth.organizationId };
    });
    });
  }
}
