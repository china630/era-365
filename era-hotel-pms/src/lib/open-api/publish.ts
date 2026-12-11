import { randomUUID } from 'node:crypto';
import type { HotelWebhookEvent } from './catalogue';

type EndpointRow = { id: string; organizationId?: string };

type WebhookWriteDb = {
  hotelWebhookEndpoint: {
    findMany: (args: {
      where: { isActive: boolean; events: { has: string } };
      select: { id: true };
    }) => Promise<EndpointRow[]>;
  };
  hotelWebhookDelivery: {
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
  };
};

export async function enqueueHotelWebhook(
  input: { eventType: HotelWebhookEvent; subjectId: string; payload: Record<string, unknown> },
  db?: WebhookWriteDb,
): Promise<{ queued: number }> {
  try {
    const client = db ?? (await defaultDb());
    if (!client?.hotelWebhookEndpoint?.findMany || !client.hotelWebhookDelivery?.create) return { queued: 0 };
    const endpoints = await client.hotelWebhookEndpoint.findMany({
      where: { isActive: true, events: { has: input.eventType } },
      select: { id: true },
    });
    if (!Array.isArray(endpoints) || endpoints.length === 0) return { queued: 0 };
    const eventId = randomUUID();
    const payload = JSON.stringify({
      id: eventId,
      type: input.eventType,
      subjectId: input.subjectId,
      data: input.payload,
    });
    if (payload.length > 32_000) return { queued: 0 };
    let queued = 0;
    for (const endpoint of endpoints) {
      try {
        await client.hotelWebhookDelivery.create({
          data: {
            endpointId: endpoint.id,
            eventType: input.eventType,
            eventId,
            payload,
            status: 'PENDING',
            attempts: 0,
            nextAttemptAt: new Date(),
          },
        });
        queued += 1;
      } catch (err) {
        const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
        if (code === 'P2002') continue;
        throw err;
      }
    }
    return { queued };
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : 'error';
    console.error('[hotel-open-api] enqueue failed', input.eventType, code);
    return { queued: 0 };
  }
}

async function defaultDb(): Promise<WebhookWriteDb | null> {
  try {
    const { prisma } = await import('@/lib/prisma');
    return prisma as unknown as WebhookWriteDb;
  } catch {
    return null;
  }
}
