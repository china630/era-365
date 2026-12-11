import { OpenApiError } from './errors';

function isProduction(): boolean {
  return (process.env.NODE_ENV ?? '').trim().toLowerCase() === 'production';
}

/** Loopback and link-local hosts. Production refuses them so a webhook cannot reach the node. */
export function isBlockedWebhookHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host === '0.0.0.0' || host === '::' || host === '::1') {
    return true;
  }
  if (host.startsWith('127.')) return true;
  if (host.startsWith('fe80:') || host === 'fe80::' || host.startsWith('fe80::')) return true;
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const parts = v4.slice(1).map((part) => Number(part));
    if (parts.some((n) => n > 255)) return true;
    const [a, b] = parts;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 0) return true;
  }
  return false;
}

export function assertWebhookUrl(raw: string, opts?: { production?: boolean }): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new OpenApiError(400, 'WEBHOOK_URL', 'Webhook URL must be an absolute http(s) URL');
  }
  if (url.username || url.password) {
    throw new OpenApiError(400, 'WEBHOOK_URL', 'Webhook URL must not include credentials');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new OpenApiError(400, 'WEBHOOK_URL', 'Webhook URL must be http or https');
  }
  const production = opts?.production ?? isProduction();
  if (production && isBlockedWebhookHost(url.hostname)) {
    throw new OpenApiError(400, 'WEBHOOK_URL_BLOCKED', 'Webhook URL host is not allowed');
  }
  return url;
}
