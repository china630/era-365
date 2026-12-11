import { randomUUID } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { decryptSecret, encryptSecret } from '@/lib/crypto/secret-box';
import { generateApiKey, generateWebhookSecret } from './api-key';
import { assertEvents, assertScopes } from './catalogue';
import { attemptWebhookDelivery } from './deliver';
import { OpenApiError } from './errors';
import { assertWebhookUrl } from './webhook-url';

function publicKey(row: {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  isActive: boolean;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    keyPrefix: row.keyPrefix,
    scopes: row.scopes,
    isActive: row.isActive,
    lastUsedAt: row.lastUsedAt,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
  };
}

function publicEndpoint(row: {
  id: string;
  name: string;
  url: string;
  secretPrefix: string;
  events: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    secretPrefix: row.secretPrefix,
    events: row.events,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listApiKeys() {
  const rows = await prisma.hotelApiKey.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  return rows.map(publicKey);
}

export async function createApiKey(input: { name: string; scopes: string[]; expiresAt?: Date | null; createdBy?: string | null }) {
  const scopes = assertScopes(input.scopes);
  const generated = generateApiKey();
  const row = await prisma.hotelApiKey.create({
    data: {
      name: input.name.trim(),
      keyPrefix: generated.keyPrefix,
      keyHash: generated.keyHash,
      scopes,
      expiresAt: input.expiresAt ?? null,
      createdBy: input.createdBy ?? null,
    },
  });
  return { ...publicKey(row), apiKey: generated.raw };
}

export async function revokeApiKey(id: string) {
  const row = await prisma.hotelApiKey.findFirst({ where: { id } });
  if (!row) throw new OpenApiError(404, 'API_KEY_NOT_FOUND', 'API key not found');
  const updated = await prisma.hotelApiKey.update({
    where: { id },
    data: { isActive: false, revokedAt: row.revokedAt ?? new Date() },
  });
  return publicKey(updated);
}

export async function listWebhookEndpoints() {
  const rows = await prisma.hotelWebhookEndpoint.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  return rows.map(publicEndpoint);
}

export async function createWebhookEndpoint(input: { name: string; url: string; events: string[] }) {
  const events = assertEvents(input.events);
  const url = assertWebhookUrl(input.url);
  const secret = generateWebhookSecret();
  const row = await prisma.hotelWebhookEndpoint.create({
    data: {
      name: input.name.trim(),
      url: url.toString(),
      secretEncrypted: encryptSecret(secret.raw),
      secretPrefix: secret.secretPrefix,
      events,
    },
  });
  return { ...publicEndpoint(row), signingSecret: secret.raw };
}

export async function updateWebhookEndpoint(
  id: string,
  input: { name?: string; url?: string; events?: string[]; isActive?: boolean },
) {
  const row = await prisma.hotelWebhookEndpoint.findFirst({ where: { id } });
  if (!row) throw new OpenApiError(404, 'WEBHOOK_NOT_FOUND', 'Webhook not found');
  const events = input.events ? assertEvents(input.events) : undefined;
  const url = input.url ? assertWebhookUrl(input.url).toString() : undefined;
  const updated = await prisma.hotelWebhookEndpoint.update({
    where: { id },
    data: {
      ...(input.name ? { name: input.name.trim() } : {}),
      ...(url ? { url } : {}),
      ...(events ? { events } : {}),
      ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
    },
  });
  return publicEndpoint(updated);
}

export async function rotateWebhookSecret(id: string) {
  const row = await prisma.hotelWebhookEndpoint.findFirst({ where: { id } });
  if (!row) throw new OpenApiError(404, 'WEBHOOK_NOT_FOUND', 'Webhook not found');
  const secret = generateWebhookSecret();
  const updated = await prisma.hotelWebhookEndpoint.update({
    where: { id },
    data: { secretEncrypted: encryptSecret(secret.raw), secretPrefix: secret.secretPrefix },
  });
  return { ...publicEndpoint(updated), signingSecret: secret.raw };
}

export async function deleteWebhookEndpoint(id: string) {
  const row = await prisma.hotelWebhookEndpoint.findFirst({ where: { id } });
  if (!row) throw new OpenApiError(404, 'WEBHOOK_NOT_FOUND', 'Webhook not found');
  await prisma.hotelWebhookEndpoint.delete({ where: { id } });
  return { id, deleted: true };
}

export async function sendTestWebhook(id: string) {
  const endpoint = await prisma.hotelWebhookEndpoint.findFirst({ where: { id } });
  if (!endpoint) throw new OpenApiError(404, 'WEBHOOK_NOT_FOUND', 'Webhook not found');
  if (!decryptSecret(endpoint.secretEncrypted)) {
    throw new OpenApiError(409, 'WEBHOOK_SECRET', 'Signing secret is unavailable. Rotate it and try again.');
  }
  const eventId = randomUUID();
  const sentAt = new Date().toISOString();
  const payload = JSON.stringify({
    id: eventId,
    type: 'webhook.test',
    subjectId: endpoint.id,
    data: { endpointId: endpoint.id, sentAt },
  });
  const delivery = await prisma.hotelWebhookDelivery.create({
    data: {
      endpointId: endpoint.id,
      eventType: 'webhook.test',
      eventId,
      payload,
      status: 'PENDING',
      attempts: 0,
      nextAttemptAt: new Date(),
    },
  });
  const result = await attemptWebhookDelivery({
    id: delivery.id,
    eventType: 'webhook.test',
    payload,
    attempts: 0,
    endpoint: {
      id: endpoint.id,
      url: endpoint.url,
      secretEncrypted: endpoint.secretEncrypted,
      isActive: endpoint.isActive,
    },
  });
  const saved = await prisma.hotelWebhookDelivery.update({
    where: { id: delivery.id },
    data: {
      status: result.status,
      attempts: result.attempts,
      nextAttemptAt: result.nextAttemptAt,
      httpStatus: result.httpStatus,
      responseSnippet: result.responseSnippet,
      lastError: result.lastError,
      deliveredAt: result.deliveredAt,
    },
  });
  return {
    id: saved.id,
    status: saved.status,
    httpStatus: saved.httpStatus,
    lastError: saved.lastError,
    attempts: saved.attempts,
  };
}

export async function listWebhookDeliveries(query: { endpointId?: string; status?: string; limit?: number }) {
  const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
  const statuses = ['PENDING', 'DELIVERED', 'FAILED', 'DEAD'] as const;
  if (query.status && !(statuses as readonly string[]).includes(query.status)) {
    throw new OpenApiError(400, 'DELIVERY_STATUS', 'Unknown delivery status');
  }
  return prisma.hotelWebhookDelivery.findMany({
    where: {
      ...(query.endpointId ? { endpointId: query.endpointId } : {}),
      ...(query.status ? { status: query.status as (typeof statuses)[number] } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: {
      id: true,
      endpointId: true,
      eventType: true,
      eventId: true,
      status: true,
      attempts: true,
      nextAttemptAt: true,
      httpStatus: true,
      lastError: true,
      deliveredAt: true,
      createdAt: true,
    },
  });
}

export async function retryWebhookDelivery(id: string) {
  const row = await prisma.hotelWebhookDelivery.findFirst({ where: { id } });
  if (!row) throw new OpenApiError(404, 'DELIVERY_NOT_FOUND', 'Delivery not found');
  const updated = await prisma.hotelWebhookDelivery.update({
    where: { id },
    data: { status: 'PENDING', attempts: 0, nextAttemptAt: new Date(), lastError: null },
  });
  return {
    id: updated.id,
    status: updated.status,
    attempts: updated.attempts,
    nextAttemptAt: updated.nextAttemptAt,
  };
}
