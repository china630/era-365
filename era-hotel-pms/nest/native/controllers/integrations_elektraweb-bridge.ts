import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { withHotelPublicHttp, nestHeader } from "../../bridge";
import { z } from 'zod';
import { authenticateBridgeRequest } from '@/lib/integration/elektraweb-bridge/auth';
import { runInSatelliteTenant } from '@era/satellite-kit';
import { bridgeEnvelopeSchema, ingestElektrawebBridgeEnvelope } from '@/lib/integration/elektraweb-bridge/ingest';
const batchSchema = z.object({
  items: z.array(bridgeEnvelopeSchema).min(1).max(20),
});

@Controller()
export class IntegrationsElektrawebBridgeController {
  @Post("api/integrations/elektraweb-bridge")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {


  try {
    const auth = await authenticateBridgeRequest({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() });
    return runInSatelliteTenant(auth.organizationId, async () => {
      const json = (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);

      if (json && typeof json === 'object' && Array.isArray((json as { items?: unknown }).items)) {
        const { items } = batchSchema.parse(json);
        const order = { guest: 0, reservation: 1, folio: 2, unknown: 3 } as const;
        const sorted = [...items].sort((a, b) => {
          const ea = a.entityHint ?? 'unknown';
          const eb = b.entityHint ?? 'unknown';
          return order[ea] - order[eb];
        });
        const results = [];
        for (const item of sorted) {
          results.push(await ingestElektrawebBridgeEnvelope(auth, item));
        }
        return {
          organizationId: auth.organizationId,
          elektrawebHotelId: auth.elektrawebHotelId,
          results,
        };
      }

      const envelope = bridgeEnvelopeSchema.parse(json);
      return ingestElektrawebBridgeEnvelope(auth, envelope);
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === "ElektrawebBridgeDisabledError" ||
        (err as { code?: string }).code === "ELEKTRAWEB_BRIDGE_DISABLED")
    ) {
      throw new HttpException({
          error: err.message,
          code: "ELEKTRAWEB_BRIDGE_DISABLED",
          retryable: false,
        }, 503);
    }
    if (err instanceof Error && err.message.includes('HOTELID mismatch')) {
      throw new HttpException({ error: err.message }, 409);
    }
    throw err;
  }
    });
  }
}
