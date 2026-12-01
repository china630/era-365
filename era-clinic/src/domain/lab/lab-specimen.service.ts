import type { Prisma } from "@prisma/client";
import {
  assertTenantRawOrganizationId,
  type SatelliteTransactionClient,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { luhnCheckDigit } from "@/domain/lis/luhn";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { enqueueSpecimenPrintJob, pickOnlineConnector } from "@/domain/lis/lis-print-job.service";

const DEFAULT_CONTAINER = "DEFAULT";

type Tx = SatelliteTransactionClient | Prisma.TransactionClient;

export async function issueBarcode(organizationId: string, tx: Tx): Promise<string> {
  const orgId = assertTenantRawOrganizationId(organizationId);
  await tx.$executeRaw`
    INSERT INTO lab_barcode_sequence (organization_id, next, updated_at)
    VALUES (${orgId}, 1, NOW())
    ON CONFLICT (organization_id) DO NOTHING`;
  const rows = await tx.$queryRaw<{ next: bigint }[]>`
    SELECT next FROM lab_barcode_sequence WHERE organization_id = ${orgId} FOR UPDATE`;
  const current = rows[0]?.next ?? BigInt(1);
  await tx.$executeRaw`
    UPDATE lab_barcode_sequence
    SET next = ${current + BigInt(1)}, updated_at = NOW()
    WHERE organization_id = ${orgId}`;
  const nine = String(current).padStart(9, "0");
  return luhnCheckDigit(nine);
}

function containerKeyForItem(item: {
  diagnosticService: { containerType: string | null } | null;
}): string {
  return item.diagnosticService?.containerType?.trim() || DEFAULT_CONTAINER;
}

export async function createSpecimensForOrder(
  tx: Tx,
  params: {
    organizationId: string;
    labOrderId: string;
    items: {
      id: string;
      diagnosticService: { containerType: string | null } | null;
    }[];
    collectedByUserId?: string;
  },
): Promise<{ specimenId: string; containerType: string; barcode: string; itemIds: string[] }[]> {
  const groups = new Map<string, string[]>();
  for (const item of params.items) {
    const key = containerKeyForItem(item);
  const ids = groups.get(key) ?? [];
    ids.push(item.id);
    groups.set(key, ids);
  }
  const out: { specimenId: string; containerType: string; barcode: string; itemIds: string[] }[] =
    [];
  for (const [containerType, itemIds] of groups) {
    const barcode = await issueBarcode(params.organizationId, tx);
    const specimen = await tx.labSpecimen.create({
      data: {
        organizationId: params.organizationId,
        labOrderId: params.labOrderId,
        barcode,
        containerType,
        status: "COLLECTED",
        collectedAt: new Date(),
        collectedByUserId: params.collectedByUserId ?? null,
      },
    });
    await tx.labOrderItem.updateMany({
      where: { id: { in: itemIds }, organizationId: params.organizationId },
      data: { specimenId: specimen.id },
    });
    out.push({ specimenId: specimen.id, containerType, barcode, itemIds });
  }
  return out;
}

export async function recollectSpecimen(params: {
  organizationId: string;
  specimenId: string;
  reason: string;
  actorUserId: string;
  enqueuePrint?: boolean;
}): Promise<{ oldId: string; newSpecimen: { id: string; barcode: string; containerType: string } }> {
  return prisma.$transaction(async (tx) => {
    const old = await tx.labSpecimen.findFirst({
      where: { id: params.specimenId, organizationId: params.organizationId },
      include: { orderItems: { select: { id: true } } },
    });
    if (!old) throw new Error("Specimen not found");
    await tx.labSpecimen.update({
      where: { id: old.id },
      data: { status: "REJECTED", rejectReason: params.reason },
    });
    const barcode = await issueBarcode(params.organizationId, tx);
    const created = await tx.labSpecimen.create({
      data: {
        organizationId: params.organizationId,
        labOrderId: old.labOrderId,
        barcode,
        containerType: old.containerType,
        status: "COLLECTED",
        collectedAt: new Date(),
        collectedByUserId: params.actorUserId,
      },
    });
    await tx.labOrderItem.updateMany({
      where: { id: { in: old.orderItems.map((i: { id: string }) => i.id) } },
      data: { specimenId: created.id },
    });
    await recordClinicAudit(
      { userId: params.actorUserId },
      "LabSpecimen",
      old.id,
      "recollect",
      { reason: params.reason, newSpecimenId: created.id, barcode },
    );
    return {
      oldId: old.id,
      newSpecimen: { id: created.id, barcode, containerType: created.containerType },
    };
  }).then(async (result) => {
    if (params.enqueuePrint) {
      await enqueueSpecimenPrintJob(prisma, {
        organizationId: params.organizationId,
        specimenId: result.newSpecimen.id,
        requestedByUserId: params.actorUserId,
        copies: 1,
      });
    }
    return result;
  });
}

export async function reprintSpecimen(params: {
  organizationId: string;
  specimenId: string;
  actorUserId: string;
  copies?: number;
}): Promise<{ printJobId: string | null; printRoute: "CONNECTOR" | "BROWSER" }> {
  const specimen = await prisma.labSpecimen.findFirst({
    where: { id: params.specimenId, organizationId: params.organizationId },
  });
  if (!specimen) throw new Error("Specimen not found");
  if (specimen.status === "REJECTED") throw new Error("Cannot reprint rejected specimen");
  const updated = await prisma.labSpecimen.update({
    where: { id: specimen.id },
    data: { printCount: { increment: 1 }, lastPrintedAt: new Date() },
  });
  await recordClinicAudit(
    { userId: params.actorUserId },
    "LabSpecimen",
    specimen.id,
    "reprint",
    { printCount: updated.printCount },
  );
  const connector = await pickOnlineConnector(params.organizationId);
  if (!connector) {
    return { printJobId: null, printRoute: "BROWSER" };
  }
  const jobId = await enqueueSpecimenPrintJob(prisma, {
    organizationId: params.organizationId,
    specimenId: specimen.id,
    requestedByUserId: params.actorUserId,
    copies: params.copies ?? 1,
    connectorId: connector.id,
  });
  return { printJobId: jobId, printRoute: "CONNECTOR" };
}

export async function collectLabOrderWithSpecimens(
  labOrderId: string,
  opts: { userId: string; print?: boolean },
) {
  const organizationId = requestOrganizationId();
  return prisma.$transaction(async (tx) => {
    const order = await tx.labOrder.findFirst({
      where: { id: labOrderId, organizationId },
      include: {
        patientRef: true,
        visit: true,
        items: {
          include: { diagnosticService: { select: { containerType: true } } },
        },
      },
    });
    if (!order) throw new Error("Lab order not found");
    await tx.labOrder.update({
      where: { id: order.id },
      data: { status: "COLLECTED", collectedAt: new Date() },
    });
    const created = await createSpecimensForOrder(tx, {
      organizationId,
      labOrderId: order.id,
      items: order.items,
      collectedByUserId: opts.userId,
    });
    const specimens: {
      id: string;
      barcode: string;
      containerType: string;
      containerLabel: string;
      printJob?: { id: string; status: string };
    }[] = [];
    let printRoute: "CONNECTOR" | "BROWSER" = "BROWSER";
    const connector = opts.print ? await pickOnlineConnector(organizationId) : null;
    if (connector) printRoute = "CONNECTOR";
    for (const row of created) {
      const entry: (typeof specimens)[number] = {
        id: row.specimenId,
        barcode: row.barcode,
        containerType: row.containerType,
        containerLabel: row.containerType,
      };
      if (opts.print && connector) {
        const jobId = await enqueueSpecimenPrintJob(tx, {
          organizationId,
          specimenId: row.specimenId,
          requestedByUserId: opts.userId,
          copies: 1,
          connectorId: connector.id,
        });
        entry.printJob = { id: jobId, status: "QUEUED" };
      }
      specimens.push(entry);
    }
    await recordClinicAudit(
      { userId: opts.userId },
      "LabOrder",
      order.id,
      "collect",
      { specimenCount: specimens.length },
    );
    return {
      ...order,
      status: "COLLECTED" as const,
      collectedAt: new Date(),
      specimens,
      printRoute,
    };
  });
}

export async function listSpecimensForOrder(labOrderId: string, organizationId: string) {
  return prisma.labSpecimen.findMany({
    where: { labOrderId, organizationId },
    orderBy: { createdAt: "asc" },
    include: {
      printJobs: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
}