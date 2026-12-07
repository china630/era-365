import { Prisma, PrismaClient, type LisConnectorStatus } from "@prisma/client";
import {
  asSatellitePrisma,
  createSatelliteTenantExtension,
  type SatellitePrisma,
} from "@era/satellite-kit/tenancy";

type AppPrisma = SatellitePrisma<PrismaClient>;

/**
 * Columns required to accept or reject a connector token before the org is known.
 * `LisConnector` has no `revokedAt`; REVOKED / REJECTED live on `status`.
 */
const LIS_CONNECTOR_AUTH_SELECT = {
  id: true,
  organizationId: true,
  status: true,
  hmacRequired: true,
  tokenHash: true,
  statusReason: true,
} as const;

export type LisConnectorAuthRow = {
  id: string;
  organizationId: string;
  status: LisConnectorStatus;
  hmacRequired: boolean;
  tokenHash: string | null;
  statusReason: string | null;
};

type TokenHashLookup = (tokenHash: string) => Promise<LisConnectorAuthRow | null>;

const globalForPrisma = globalThis as unknown as {
  prisma?: AppPrisma;
  findLisConnectorByTokenHash?: TokenHashLookup;
};

function createClients(): { prisma: AppPrisma; findLisConnectorByTokenHash: TokenHashLookup } {
  // Same process pool as the extended client. `$extends` does not wrap `base`,
  // so this lookup does not run the tenant extension (SHARED pool has no ALS yet).
  const base = new PrismaClient();
  const prisma = asSatellitePrisma(
    base.$extends(createSatelliteTenantExtension(Prisma as never) as never) as unknown as PrismaClient,
  );
  const findLisConnectorByTokenHash: TokenHashLookup = (tokenHash) =>
    base.lisConnector.findFirst({
      where: { tokenHash },
      select: LIS_CONNECTOR_AUTH_SELECT,
    });
  return { prisma, findLisConnectorByTokenHash };
}

const created =
  globalForPrisma.prisma && globalForPrisma.findLisConnectorByTokenHash
    ? {
        prisma: globalForPrisma.prisma,
        findLisConnectorByTokenHash: globalForPrisma.findLisConnectorByTokenHash,
      }
    : createClients();

export const prisma = created.prisma;

/**
 * Pool-unique credential read. The org is on the row, so the tenant extension
 * cannot run yet (it throws SATELLITE_ORG_UNBOUND when the process org is unset).
 * Not a general unfiltered client — tokenHash is `@unique`, and only auth columns
 * are returned. Every later query uses `prisma` inside `runWithSatelliteTenant`.
 */
export const findLisConnectorByTokenHash = created.findLisConnectorByTokenHash;

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
  globalForPrisma.findLisConnectorByTokenHash = findLisConnectorByTokenHash;
}
