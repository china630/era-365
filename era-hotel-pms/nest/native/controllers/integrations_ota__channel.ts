import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { normalizeOtaWebhookBody, upsertOtaReservation } from '@/lib/channel/ota-ingest.service';
import { resolveChannelAdapter } from '@/lib/channel/adapters/registry';
import { logSyncError } from '@/lib/services/channel.service';
const bodySchema = z.object({
  event: z.string().min(1),
  externalReservationId: z.string().optional(),
  payload: z.record(z.unknown()).optional(),
});

/** OTA webhook ingest — normalized payload → idempotent reservation upsert. */

@Controller()
export class IntegrationsOtaChannelController {
  @Post("api/integrations/ota/:channel")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  
    const { channel } = httpReq.params;
    const secret = process.env.ERA_OTA_WEBHOOK_SECRET?.trim();
    if (!secret) {
      throw new HttpException({ error: 'OTA webhook secret not configured' }, 503);
    }
    const header = nestHeader(httpReq, 'x-era-ota-secret')?.trim();
    if (!header || header !== secret) {
      throw new HttpException({ error: 'Unauthorized' }, 401);
    }

    const raw = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const normalized = normalizeOtaWebhookBody(channel, raw as Record<string, unknown>);

    if (!normalized.externalReservationId) {
      throw new Error('externalReservationId is required');
    }

    const adapter = await resolveChannelAdapter();
    let result;
    try {
      result = await upsertOtaReservation(normalized);
      if (adapter.ackReservation) {
        await adapter.ackReservation(normalized.externalReservationId);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'OTA ingest failed';
      await logSyncError({
        otaReference: normalized.externalReservationId,
        errorMessage: message,
      });
      throw err;
    }

    return {
      accepted: true,
      channel,
      adapter: adapter.code,
      mode: adapter.code,
      ...serialize(result),
    };
    });
  }
}
