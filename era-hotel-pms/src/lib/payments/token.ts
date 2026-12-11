import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { getSecret } from '@era/satellite-kit/secrets';

type TokenPayload = { o: string; i: string; n: string; e: number };

function b64url(buf: Buffer): string {
  return buf.toString('base64url');
}

function tokenKey(): string {
  let dedicated = '';
  try {
    dedicated = getSecret('HOTEL_SECRET_BOX_KEY');
  } catch {
    dedicated = '';
  }
  return dedicated.trim() || 'era-hotel-payment-link-dev';
}

export function hashPaymentToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function issuePaymentToken(input: {
  organizationId: string;
  intentId: string;
  expiresAt: number;
}): { token: string; hash: string } {
  const nonce = randomBytes(16).toString('base64url');
  const body = b64url(
    Buffer.from(JSON.stringify({ o: input.organizationId, i: input.intentId, n: nonce, e: input.expiresAt } satisfies TokenPayload)),
  );
  const sig = b64url(createHmac('sha256', tokenKey()).update(body).digest());
  const token = `v1.${body}.${sig}`;
  return { token, hash: hashPaymentToken(token) };
}

export function readPaymentToken(
  token: string,
  now: number,
): { organizationId: string; intentId: string; expiresAt: number } | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return null;
  const body = parts[1] ?? '';
  const sig = parts[2] ?? '';
  const expected = b64url(createHmac('sha256', tokenKey()).update(body).digest());
  const left = Buffer.from(expected);
  const right = Buffer.from(sig);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  let parsed: TokenPayload;
  try {
    parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
  } catch {
    return null;
  }
  if (!parsed || typeof parsed.o !== 'string' || typeof parsed.i !== 'string' || typeof parsed.e !== 'number') {
    return null;
  }
  if (parsed.e <= now) return null;
  return { organizationId: parsed.o, intentId: parsed.i, expiresAt: parsed.e };
}
