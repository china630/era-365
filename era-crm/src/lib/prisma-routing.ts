import { PrismaClient } from "@prisma/client";

/**
 * Routing lookups only: globally unique keys (`publicId`, ICS token scan) before
 * tenant ALS is known. Must not be used for ordinary tenant-scoped reads.
 */
const globalForRouting = globalThis as unknown as { crmPrismaRouting?: PrismaClient };

export const prismaRouting: PrismaClient =
  globalForRouting.crmPrismaRouting ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForRouting.crmPrismaRouting = prismaRouting;
}