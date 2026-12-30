import { prismaRouting } from "@/lib/prisma-routing";

export type RoutedIntegrationConnection = {
  id: string;
  organizationId: string;
  providerKey: string;
  enabled: boolean;
  configJson: string;
  secretsEnc: string | null;
};

/** Resolve hook target by globally unique `publicId` (no tenant bind yet). */
export async function findIntegrationConnectionByPublicId(
  publicId: string,
): Promise<RoutedIntegrationConnection | null> {
  return prismaRouting.integrationConnection.findUnique({
    where: { publicId },
    select: {
      id: true,
      organizationId: true,
      providerKey: true,
      enabled: true,
      configJson: true,
      secretsEnc: true,
    },
  });
}

/** List enabled ICS feed connections for token matching (routing client). */
export async function listIcsFeedConnectionsForTokenRouting(): Promise<
  RoutedIntegrationConnection[]
> {
  return prismaRouting.integrationConnection.findMany({
    where: { providerKey: "ics_feed", enabled: true },
    select: {
      id: true,
      organizationId: true,
      providerKey: true,
      enabled: true,
      configJson: true,
      secretsEnc: true,
    },
    take: 200,
  });
}

/** Orgs with integration worker work (SHARED fallback when pool registry is empty). */
export async function discoverIntegrationWorkerOrganizationIds(): Promise<string[]> {
  const [connections, outbox, inbound] = await Promise.all([
    prismaRouting.integrationConnection.findMany({
      where: { enabled: true },
      distinct: ["organizationId"],
      select: { organizationId: true },
    }),
    prismaRouting.integrationOutbox.findMany({
      where: { status: { in: ["PENDING", "SENDING"] } },
      distinct: ["organizationId"],
      select: { organizationId: true },
    }),
    prismaRouting.inboundEvent.findMany({
      where: { processedAt: null },
      distinct: ["organizationId"],
      select: { organizationId: true },
    }),
  ]);
  const ids = [...connections, ...outbox, ...inbound].map((r) => r.organizationId?.trim()).filter(Boolean);
  return [...new Set(ids as string[])];
}