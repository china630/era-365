import { decryptSecret } from '@/lib/crypto/secret-box';
import { assertWebhookUrl } from './webhook-url';
import { clipResponseSnippet, nextDeliveryDecision, signWebhookBody } from './webhook-sign';

export type DeliveryTarget = {
  id: string;
  url: string;
  secretEncrypted: string;
  isActive: boolean;
};

export type DeliveryAttemptInput = {
  id: string;
  eventType: string;
  payload: string;
  attempts: number;
  endpoint: DeliveryTarget;
};

export type DeliveryAttemptResult = {
  status: 'DELIVERED' | 'FAILED' | 'DEAD';
  attempts: number;
  nextAttemptAt: Date;
  httpStatus: number | null;
  responseSnippet: string | null;
  lastError: string | null;
  deliveredAt: Date | null;
};

export async function attemptWebhookDelivery(
  row: DeliveryAttemptInput,
  deps?: { fetchImpl?: typeof fetch; now?: Date },
): Promise<DeliveryAttemptResult> {
  const now = deps?.now ?? new Date();
  const attempts = row.attempts + 1;
  const fail = (lastError: string, httpStatus: number | null = null, snippet: string | null = null): DeliveryAttemptResult => {
    const decision = nextDeliveryDecision({ ok: false, attempts, now });
    return {
      status: decision.status,
      attempts,
      nextAttemptAt: decision.nextAttemptAt,
      httpStatus,
      responseSnippet: snippet,
      lastError,
      deliveredAt: null,
    };
  };

  if (!row.endpoint.isActive) return fail('endpoint inactive');
  let url: URL;
  try {
    url = assertWebhookUrl(row.endpoint.url);
  } catch (err) {
    return fail(err instanceof Error ? err.message : 'webhook url blocked');
  }
  const secret = decryptSecret(row.endpoint.secretEncrypted);
  if (!secret) return fail('signing secret unavailable');

  const timestamp = String(Math.floor(now.getTime() / 1000));
  const signature = signWebhookBody(secret, timestamp, row.payload);
  const fetchImpl = deps?.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(url.toString(), {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
      headers: {
        'Content-Type': 'application/json',
        'X-ERA-Signature': signature,
        'X-ERA-Event': row.eventType,
        'X-ERA-Delivery-Id': row.id,
        'X-ERA-Timestamp': timestamp,
      },
      body: row.payload,
    });
    const text = await response.text().catch(() => '');
    const snippet = text ? clipResponseSnippet(text) : null;
    if (response.status >= 300 && response.status < 400) {
      return fail('redirect refused', response.status, snippet);
    }
    if (response.ok) {
      const decision = nextDeliveryDecision({ ok: true, attempts, now });
      return {
        status: 'DELIVERED',
        attempts,
        nextAttemptAt: decision.nextAttemptAt,
        httpStatus: response.status,
        responseSnippet: snippet,
        lastError: null,
        deliveredAt: decision.deliveredAt,
      };
    }
    return fail(`http ${response.status}`, response.status, snippet);
  } catch {
    return fail('delivery failed');
  }
}
