import { hashApiKey } from './api-key';
import { findApiKeyByHash, touchApiKeyLastUsed, type StoredApiKey } from './api-key-store';
import type { OpenApiScope } from './catalogue';
import { OpenApiError } from './errors';
import { takeOpenApiRateLimit } from './rate-limit';

export type OpenApiPrincipal = {
  keyId: string;
  organizationId: string;
  scopes: string[];
};

const PER_KEY_LIMIT = 120;
const ANONYMOUS_LIMIT = 30;
const PROCESS_LIMIT = 1000;

export async function authenticateOpenApiKey(
  raw: string,
  scope: OpenApiScope | null,
  deps?: { lookup?: (keyHash: string) => Promise<StoredApiKey | null>; now?: Date },
): Promise<OpenApiPrincipal> {
  const now = deps?.now ?? new Date();
  const processGate = takeOpenApiRateLimit('open-api:process', PROCESS_LIMIT, now.getTime());
  if (!processGate.ok) {
    throw new OpenApiError(429, 'OPEN_API_RATE_LIMIT', 'Too many requests', {
      retryAfterSec: processGate.retryAfterSec,
    });
  }
  const presented = raw.trim();
  if (!presented) {
    const missing = takeOpenApiRateLimit('open-api:missing', ANONYMOUS_LIMIT, now.getTime());
    if (!missing.ok) {
      throw new OpenApiError(429, 'OPEN_API_RATE_LIMIT', 'Too many requests', {
        retryAfterSec: missing.retryAfterSec,
      });
    }
    throw new OpenApiError(401, 'OPEN_API_UNAUTHORIZED', 'Unauthorized');
  }
  const keyHash = hashApiKey(presented);
  const bucket = takeOpenApiRateLimit(`open-api:key:${keyHash}`, PER_KEY_LIMIT, now.getTime());
  if (!bucket.ok) {
    throw new OpenApiError(429, 'OPEN_API_RATE_LIMIT', 'Too many requests', {
      retryAfterSec: bucket.retryAfterSec,
    });
  }
  let row: StoredApiKey | null;
  try {
    row = deps?.lookup ? await deps.lookup(keyHash) : await findApiKeyByHash(keyHash);
  } catch {
    throw new OpenApiError(503, 'OPEN_API_STORE', 'Open API store is unavailable');
  }
  if (!row || !row.isActive || row.revokedAt || (row.expiresAt && row.expiresAt.getTime() <= now.getTime())) {
    throw new OpenApiError(401, 'OPEN_API_UNAUTHORIZED', 'Unauthorized');
  }
  if (scope && !row.scopes.includes(scope)) {
    throw new OpenApiError(403, 'OPEN_API_FORBIDDEN', 'Missing scope');
  }
  if (!deps?.lookup) void touchApiKeyLastUsed(row.id, now);
  return { keyId: row.id, organizationId: row.organizationId, scopes: row.scopes };
}
