import { prismaRouting } from "@/lib/prisma-routing";

export type RoutedIntegrationConnection = {
  id: string;
  organizationId: string;
  providerKey: string;
  enabled: boolean;
  configJson: string;
  secretsEnc: string | null;
  webhookSecret: string | null;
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
      webhookSecret: true,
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
      webhookSecret: true,
    },
    take: 200,
  });
}