import { createHmac, randomBytes } from 'node:crypto';
import { generateApiKey, hashApiKey } from '@/lib/open-api/api-key';
import { authenticateOpenApiKey } from '@/lib/open-api/authenticate';
import { assertEvents, assertScopes, HOTEL_WEBHOOK_EVENTS, keycardActionFor } from '@/lib/open-api/catalogue';
import { attemptWebhookDelivery } from '@/lib/open-api/deliver';
import { OpenApiError } from '@/lib/open-api/errors';
import { hotelOpenApiDocument } from '@/lib/open-api/openapi-document';
import { enqueueHotelWebhook } from '@/lib/open-api/publish';
import { resetOpenApiRateLimitForTests, takeOpenApiRateLimit } from '@/lib/open-api/rate-limit';
import { nextDeliveryDecision, signWebhookBody, WEBHOOK_MAX_ATTEMPTS } from '@/lib/open-api/webhook-sign';
import { assertWebhookUrl, isBlockedWebhookHost } from '@/lib/open-api/webhook-url';
import { encryptSecret } from '@/lib/crypto/secret-box';

const ORG = '11111111-1111-4111-8111-111111111111';

describe('hotel open api and webhooks', () => {
  beforeEach(() => {
    resetOpenApiRateLimitForTests();
  });

  it('stores only a hash and a short prefix for a new key', () => {
    const key = generateApiKey();
    expect(key.keyPrefix).toHaveLength(12);
    expect(key.raw.startsWith(key.keyPrefix)).toBe(true);
    expect(key.keyHash).toBe(hashApiKey(key.raw));
    expect(key.keyHash).toHaveLength(64);
    expect(key.raw).not.toBe(key.keyHash);
  });

  it('rejects an unknown scope and an empty event list', () => {
    expect(() => assertScopes(['rooms:read', 'not-a-scope'])).toThrow(OpenApiError);
    expect(() => assertEvents([])).toThrow(OpenApiError);
    expect(assertEvents(['reservation.checked_in'])).toEqual(['reservation.checked_in']);
  });

  it('blocks loopback and link-local hosts in production and allows them outside it', () => {
    expect(isBlockedWebhookHost('127.0.0.1')).toBe(true);
    expect(isBlockedWebhookHost('169.254.169.254')).toBe(true);
    expect(isBlockedWebhookHost('localhost')).toBe(true);
    expect(() => assertWebhookUrl('http://127.0.0.1/hooks', { production: true })).toThrow(OpenApiError);
    expect(assertWebhookUrl('http://127.0.0.1/hooks', { production: false }).hostname).toBe('127.0.0.1');
    expect(() => assertWebhookUrl('file:///tmp/hook', { production: false })).toThrow(OpenApiError);
    expect(assertWebhookUrl('https://locks.example.test/v1', { production: true }).protocol).toBe('https:');
  });

  it('signs the timestamp and raw body and stops after the attempt ceiling', () => {
    const body = '{"type":"reservation.checked_in"}';
    const signature = signWebhookBody('signing-material', '1700000000', body);
    const expected = createHmac('sha256', 'signing-material').update(`1700000000.${body}`).digest('hex');
    expect(signature).toBe(`sha256=${expected}`);
    const now = new Date('2026-12-11T12:00:00.000Z');
    expect(nextDeliveryDecision({ ok: false, attempts: WEBHOOK_MAX_ATTEMPTS - 1, now }).status).toBe('FAILED');
    expect(nextDeliveryDecision({ ok: false, attempts: WEBHOOK_MAX_ATTEMPTS, now }).status).toBe('DEAD');
    expect(nextDeliveryDecision({ ok: true, attempts: 1, now }).status).toBe('DELIVERED');
    expect(keycardActionFor('reservation.checked_in')).toBe('ISSUE');
    expect(keycardActionFor('reservation.room_changed')).toBe('RECODE');
    expect(keycardActionFor('reservation.cancelled')).toBe('REVOKE');
  });

  it('rate-limits a key and rejects a missing scope without accepting another organization', async () => {
    const raw = `era_hk_${randomBytes(18).toString('base64url')}`;
    const row = {
      id: 'key-1',
      organizationId: ORG,
      scopes: ['rooms:read'],
      isActive: true,
      expiresAt: null,
      revokedAt: null,
    };
    const principal = await authenticateOpenApiKey(raw, 'rooms:read', {
      lookup: async (hash) => (hash === hashApiKey(raw) ? row : null),
    });
    expect(principal.organizationId).toBe(ORG);
    await expect(
      authenticateOpenApiKey(raw, 'keycards:write', {
        lookup: async () => row,
      }),
    ).rejects.toMatchObject({ status: 403, code: 'OPEN_API_FORBIDDEN' });
    await expect(
      authenticateOpenApiKey(raw, 'rooms:read', {
        lookup: async () => ({ ...row, revokedAt: new Date() }),
      }),
    ).rejects.toMatchObject({ status: 401 });
    resetOpenApiRateLimitForTests();
    for (let i = 0; i < 3; i += 1) takeOpenApiRateLimit('bucket', 3, 1_000);
    expect(takeOpenApiRateLimit('bucket', 3, 1_000).ok).toBe(false);
  });

  it('posts a signed webhook and does not follow a redirect', async () => {
    process.env.HOTEL_SECRET_BOX_KEY = randomBytes(24).toString('hex');
    const secret = `era_wh_${randomBytes(18).toString('base64url')}`;
    const payload = '{"id":"evt-1","type":"webhook.test"}';
    const now = new Date('2026-12-11T12:00:00.000Z');
    const stamp = String(Math.floor(now.getTime() / 1000));
    let seen: { signature?: string; event?: string; delivery?: string; body?: string } = {};
    const ok = await attemptWebhookDelivery(
      {
        id: 'del-1',
        eventType: 'webhook.test',
        payload,
        attempts: 0,
        endpoint: {
          id: 'ep-1',
          url: 'https://partner.example.test/hooks',
          secretEncrypted: encryptSecret(secret),
          isActive: true,
        },
      },
      {
        now,
        fetchImpl: async (_url, init) => {
          const headers = new Headers(init?.headers);
          seen = {
            signature: headers.get('X-ERA-Signature') ?? undefined,
            event: headers.get('X-ERA-Event') ?? undefined,
            delivery: headers.get('X-ERA-Delivery-Id') ?? undefined,
            body: String(init?.body ?? ''),
          };
          return new Response('ok', { status: 200 });
        },
      },
    );
    expect(ok.status).toBe('DELIVERED');
    expect(seen.event).toBe('webhook.test');
    expect(seen.delivery).toBe('del-1');
    expect(seen.body).toBe(payload);
    expect(seen.signature).toBe(signWebhookBody(secret, stamp, payload));

    const redirected = await attemptWebhookDelivery(
      {
        id: 'del-2',
        eventType: 'webhook.test',
        payload,
        attempts: WEBHOOK_MAX_ATTEMPTS - 1,
        endpoint: {
          id: 'ep-1',
          url: 'https://partner.example.test/hooks',
          secretEncrypted: encryptSecret(secret),
          isActive: true,
        },
      },
      {
        fetchImpl: async () => new Response('', { status: 302, headers: { location: 'http://127.0.0.1/private' } }),
      },
    );
    expect(redirected.status).toBe('DEAD');
    expect(redirected.httpStatus).toBe(302);
  });

  it('queues one delivery per subscribed endpoint and skips a duplicate event id', async () => {
    const created: Array<Record<string, unknown>> = [];
    const db = {
      hotelWebhookEndpoint: {
        findMany: async () => [{ id: 'ep-1' }, { id: 'ep-2' }],
      },
      hotelWebhookDelivery: {
        create: async (args: { data: Record<string, unknown> }) => {
          if (created.some((row) => row.endpointId === args.data.endpointId && row.eventId === args.data.eventId)) {
            const error = new Error('unique') as Error & { code: string };
            error.code = 'P2002';
            throw error;
          }
          created.push(args.data);
          return args.data;
        },
      },
    };
    const first = await enqueueHotelWebhook(
      { eventType: 'reservation.checked_in', subjectId: 'stay-1', payload: { reservationId: 'stay-1' } },
      db,
    );
    expect(first.queued).toBe(2);
    expect(created[0]?.eventType).toBe('reservation.checked_in');
    expect(JSON.parse(String(created[0]?.payload)).data.reservationId).toBe('stay-1');
    const again = await enqueueHotelWebhook(
      { eventType: 'room.status_changed', subjectId: 'room-1', payload: { roomId: 'room-1' } },
      {
        ...db,
        hotelWebhookDelivery: {
          create: async () => {
            const error = new Error('unique') as Error & { code: string };
            error.code = 'P2002';
            throw error;
          },
        },
      },
    );
    expect(again.queued).toBe(0);
  });

  it('publishes the openapi paths, scopes, and webhook catalogue', () => {
    const doc = hotelOpenApiDocument();
    expect(doc.openapi).toBe('3.0.3');
    expect(doc.paths['/api/open/v1/buildings'].get['x-scope']).toBe('buildings:read');
    expect(doc.paths['/api/open/v1/keycards/ack'].post['x-scope']).toBe('keycards:write');
    expect(doc['x-webhook-events']).toEqual([...HOTEL_WEBHOOK_EVENTS]);
    expect(doc['x-webhook-signature'].signature).toBe('sha256=<hex>');
    expect(doc['x-scopes']).toContain('webhooks:manage');
  });
});
