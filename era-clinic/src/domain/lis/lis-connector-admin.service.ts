import { prisma } from "@/lib/prisma";
import { createLisConnectorPending, revokeLisConnector } from "@/domain/lis/lis-pairing.service";

export async function listLisConnectors(organizationId: string) {
  return prisma.lisConnector.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    include: {
      devices: { select: { id: true, name: true, active: true, sendMode: true } },
      _count: { select: { printJobs: true, inboundResultSets: true } },
    },
  });
}

export async function listInboundHeld(organizationId: string) {
  return prisma.lisInboundResultSet.findMany({
    where: {
      organizationId,
      state: { in: ["HELD", "UNMATCHED"] },
    },
    orderBy: { receivedAt: "desc" },
    take: 200,
  });
}

export async function listLabelTemplates(organizationId: string) {
  return prisma.lisLabelTemplate.findMany({
    where: { organizationId },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });
}

export async function createLabelTemplate(
  organizationId: string,
  input: {
    name: string;
    language: string;
    widthMm: number;
    heightMm: number;
    gapMm?: number;
    body: string;
    isDefault?: boolean;
  },
) {
  if (input.isDefault) {
    await prisma.lisLabelTemplate.updateMany({
      where: { organizationId, isDefault: true },
      data: { isDefault: false },
    });
  }
  return prisma.lisLabelTemplate.create({
    data: {
      organizationId,
      name: input.name,
      language: input.language,
      widthMm: input.widthMm,
      heightMm: input.heightMm,
      gapMm: input.gapMm ?? 2,
      body: input.body,
      isDefault: input.isDefault ?? false,
    },
  });
}

export { createLisConnectorPending, revokeLisConnector };