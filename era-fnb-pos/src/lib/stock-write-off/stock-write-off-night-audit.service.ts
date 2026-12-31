import { fnbTicketLineRef } from "@era/satellite-kit";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { prisma } from "@/lib/prisma";
import { resolveCatalogOrganizationId } from "@era/satellite-kit";
import { postStockWriteOffRecord } from "./stock-write-off-post.service";
import { resolveFnbStockWriteOffTiming } from "./stock-write-off-timing.service";

const OPEN_STATUSES = ["OPEN", "HELD", "PENDING_HUB"] as const;

export async function listOpenTicketsForHotelNightAudit(hubOrganizationId: string) {
  const shifts = await prisma.posShift.findMany({
    where: { status: "OPEN" },
    include: { outlet: true },
  });
  const outletIds: string[] = [];
  for (const shift of shifts) {
    const hub = await resolveCatalogOrganizationId(shift.organizationId);
    if (hub === hubOrganizationId || shift.organizationId === hubOrganizationId) {
      outletIds.push(shift.outletId);
    }
  }
  if (outletIds.length === 0) return [];

  const tickets = await prisma.ticket.findMany({
    where: {
      outletId: { in: outletIds },
      status: { in: [...OPEN_STATUSES] },
    },
    include: {
      outlet: true,
      table: true,
    },
    orderBy: { openedAt: "asc" },
    take: 500,
  });

  return tickets.map((t) => ({
    ticketId: t.id,
    ticketNo: t.offlineNo ?? t.fiscalReceiptNo ?? t.id,
    outletId: t.outletId,
    outletCode: t.outlet.code,
    tableLabel: t.table?.code ?? t.table?.name ?? null,
    waiterName: t.waiterLabel,
    status: t.status,
    openedAt: t.openedAt.toISOString(),
    totalAzn: Number(t.totalAzn),
    deepLink: `/sales?ticketId=${encodeURIComponent(t.id)}`,
  }));
}

export async function collectNightAuditStockLines(
  organizationId: string,
  businessDateYmd: string,
) {
  const timing = await resolveFnbStockWriteOffTiming(organizationId);
  if (timing !== "NIGHT_AUDIT") return [];
  const day = new Date(`${businessDateYmd}T12:00:00.000Z`);
  const records = await prisma.fnbStockWriteOffRecord.findMany({
    where: {
      organizationId,
      businessDate: day,
      status: { in: ["PENDING", "POST_FAILED"] },
    },
  });
  const out = [];
  for (const record of records) {
    const sku = (record.resolvedSku ?? record.sku)?.trim();
    if (!sku) continue;
    const outlet = await prisma.outlet.findFirst({
      where: { id: record.kitchenOutletId, organizationId },
    });
    if (!outlet) continue;
    out.push({
      ticketLineId: record.ticketLineId,
      ticketId: record.ticketId,
      sku,
      qty: Number(record.qty),
      warehouseCode: record.warehouseCode ?? outlet.financeWarehouseCode ?? undefined,
      purpose:
        record.purpose === "comp"
          ? ("comp" as const)
          : record.purpose === "house_use"
            ? ("house_use" as const)
            : ("sale" as const),
      outletCode: outlet.code,
      externalRef: fnbTicketLineRef(record.ticketId, record.ticketLineId),
    });
  }
  return out;
}

export async function executeNightAuditStockPost(input: {
  organizationId: string;
  businessDate: string;
  runId: string;
}) {
  const timing = await resolveFnbStockWriteOffTiming(input.organizationId);
  if (timing !== "NIGHT_AUDIT") {
    return { postedCount: 0, needsSkuCount: 0, failedCount: 0 };
  }
  const day = new Date(`${input.businessDate}T12:00:00.000Z`);
  const records = await prisma.fnbStockWriteOffRecord.findMany({
    where: {
      organizationId: input.organizationId,
      businessDate: day,
      status: { in: ["PENDING", "NEEDS_SKU_MAPPING", "POST_FAILED"] },
    },
  });
  let postedCount = 0;
  let needsSkuCount = 0;
  let failedCount = 0;
  for (const record of records) {
    const outlet = await prisma.outlet.findFirst({
      where: { id: record.kitchenOutletId, organizationId: input.organizationId },
    });
    if (!outlet) continue;
    const sku = (record.resolvedSku ?? record.sku)?.trim();
    if (!sku) {
      needsSkuCount += 1;
      await prisma.fnbStockWriteOffRecord.update({
        where: { id: record.id },
        data: { status: "NEEDS_SKU_MAPPING" },
      });
      continue;
    }
    const profile = await getFnbOrgProfile(input.organizationId);
  if (!profile.hotelMode) {
      const outcome = await postStockWriteOffRecord(record, outlet);
      if (outcome === "NEEDS_SKU_MAPPING") {
        needsSkuCount += 1;
        continue;
      }
      if (outcome === "POST_FAILED") {
        failedCount += 1;
        await prisma.fnbStockWriteOffRecord.update({
          where: { id: record.id },
          data: { status: "POST_FAILED", lastError: "night_audit_post_failed" },
        });
        continue;
      }
    }
    postedCount += 1;
    await prisma.fnbStockWriteOffRecord.update({
      where: { id: record.id },
      data: {
        status: "POSTED",
        postedAt: new Date(),
        nightAuditRunId: input.runId,
      },
    });
  }
  return {
    postedCount,
    needsSkuCount,
    failedCount,
    warning:
      needsSkuCount > 0
        ? `${needsSkuCount} line(s) need SKU mapping before stock is complete`
        : undefined,
  };
}