import { PrismaClient } from '@prisma/client';

/**
 * Bare client. The tenant extension has no unfiltered mode, and the key hash
 * is the only thing we know before the organization is chosen.
 * Callers may update the row they just loaded by primary key. They must not list other orgs.
 */
let discover: PrismaClient | undefined;

function bare(): PrismaClient {
  if (!discover) discover = new PrismaClient({ log: ['error'] });
  return discover;
}

export type StoredApiKey = {
  id: string;
  organizationId: string;
  scopes: string[];
  isActive: boolean;
  expiresAt: Date | null;
  revokedAt: Date | null;
};

export async function findApiKeyByHash(keyHash: string): Promise<StoredApiKey | null> {
  const row = await bare().hotelApiKey.findUnique({
    where: { keyHash },
    select: {
      id: true,
      organizationId: true,
      scopes: true,
      isActive: true,
      expiresAt: true,
      revokedAt: true,
    },
  });
  return row;
}

export async function touchApiKeyLastUsed(id: string, at: Date): Promise<void> {
  try {
    await bare().hotelApiKey.update({ where: { id }, data: { lastUsedAt: at } });
  } catch {
    // A usage stamp must not fail the partner call.
  }
}
