import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { upsertOtaReservation } from '@/lib/channel/ota-ingest.service';
import { bindingWebhookPlaintext, getChannelManagerBindingByPropertyId, isBindingPoolUnavailable } from '@/lib/channel/channel-manager-binding.service';
import { enterRequestTenant } from '@/lib/request-organization';
import { logSyncError } from '@/lib/services/channel.service';
import { secretsEqual } from '@/lib/crypto/secret-box';
import { ackBookingRevision, fetchBookingRevision, loadChannexClient } from '@/lib/channel/channex-api';
import { normalizeChannexRevision, parseChannexWebhookNotification } from '@/lib/channel/channex-booking';
const bodySchema = z.record(z.unknown());

/**
 * Channex booking webhook is a *notification*.
 * Docs: payload { booking_id, property_id, revision_id } → GET revision → ingest → POST ack.
 */

@Controller()
export class IntegrationsChannexWebhookController {
  @Post("api/integrations/channex/webhook")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  
    const raw = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const { propertyId, revisionId } = parseChannexWebhookNotification(raw);
    if (!propertyId) {
      throw new HttpException({ error: 'property_id required' }, 400);
    }
    if (!revisionId) {
      throw new HttpException({ error: 'revision_id required' }, 400);
    }

    let binding: Awaited<ReturnType<typeof getChannelManagerBindingByPropertyId>>;
    try {
      binding = await getChannelManagerBindingByPropertyId(propertyId);
    } catch (err) {
      if (isBindingPoolUnavailable(err)) {
        throw new HttpException({ error: 'Organization registry unavailable' }, 503);
      }
      throw err;
    }
    if (!binding || binding.provider !== 'channex') {
      throw new HttpException({ error: 'Unknown property' }, 404);
    }

    const expected = bindingWebhookPlaintext(binding.webhookSecretCipher);
    const headerSecret =
      nestHeader(httpReq, 'x-channex-webhook-secret')?.trim() ||
      nestHeader(httpReq, 'x-era-ota-secret')?.trim();
    if (!expected || !headerSecret || !secretsEqual(expected, headerSecret)) {
      throw new HttpException({ error: 'Unauthorized' }, 401);
    }

    const client = await loadChannexClient();
    if (!client.apiKey) {
      throw new HttpException({ error: 'Channex partner key missing' }, 503);
    }

    const pulled = await fetchBookingRevision(client, revisionId);
    if (!pulled.ok) {
      throw new HttpException({ error: `Channex revision fetch failed (${pulled.status})` }, 502);
    }
    const data = (pulled.json as { data?: { attributes?: unknown } } | null)?.data;
    const attrs = data?.attributes ?? data;
    const normalized = normalizeChannexRevision(attrs);
    if (!normalized.externalReservationId) {
      throw new HttpException({ error: 'revision missing unique_id' }, 400);
    }

    enterRequestTenant(binding.organizationId);

    try {
      const result = await upsertOtaReservation(normalized);
      const ack = await ackBookingRevision(client, revisionId);
      return {
        accepted: true,
        channel: 'channex',
        organizationId: binding.organizationId,
        acked: ack.ok,
        ...serialize(result),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Channex ingest failed';
      await logSyncError({
        otaReference: normalized.externalReservationId,
        errorMessage: message,
      });
      throw err;
    }
    });
  }
}
