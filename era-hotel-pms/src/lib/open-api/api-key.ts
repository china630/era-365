import { createHash, randomBytes } from 'node:crypto';

const KEY_MARK = 'era_hk_';

export function hashApiKey(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

/** Raw key is returned to the caller once. Persistence keeps the hash and a short prefix. */
export function generateApiKey(): { raw: string; keyPrefix: string; keyHash: string } {
  const raw = `${KEY_MARK}${randomBytes(24).toString('base64url')}`;
  return { raw, keyPrefix: raw.slice(0, 12), keyHash: hashApiKey(raw) };
}

export function generateWebhookSecret(): { raw: string; secretPrefix: string } {
  const raw = `era_wh_${randomBytes(24).toString('base64url')}`;
  return { raw, secretPrefix: raw.slice(0, 10) };
}

export function presentedApiKey(req: { get?: (name: string) => string | undefined }): string {
  const header = req.get?.('x-api-key')?.trim() ?? '';
  if (header) return header;
  const auth = req.get?.('authorization')?.trim() ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(auth);
  return match?.[1]?.trim() ?? '';
}
