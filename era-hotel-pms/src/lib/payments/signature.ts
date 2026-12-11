import { createHmac, timingSafeEqual } from 'node:crypto';

const MOCK_DOMAIN = 'era-hotel-mock-acquirer-v1';

/** Stable per organization. Not an acquirer credential and not a card secret. */
export function derivedMockWebhookKey(organizationId: string): string {
  return createHmac('sha256', MOCK_DOMAIN).update(organizationId).digest('hex');
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortValue((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

export function signPaymentWebhook(key: string, canonicalBody: string): string {
  return `sha256=${createHmac('sha256', key).update(canonicalBody).digest('hex')}`;
}

export function signaturesMatch(expected: string, presented: string): boolean {
  const left = Buffer.from(expected);
  const right = Buffer.from(presented);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
