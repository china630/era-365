import type { Prisma, PrismaClient, TicketLine } from "@prisma/client";
import type { SatelliteTransactionClient } from "@era/satellite-kit/tenancy";
import { prisma } from "@/lib/prisma";
import { currentBusinessDayKey } from "@/lib/business-day";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { stockOutletIdForTicketLine } from "@/lib/stock-consumption";
import { dispatchStockConsumptionIfEnabled } from "@/lib/stock-consumption";
import { resolveFnbStockWriteOffTiming } from "./stock-write-off-timing.service";
import { postStockWriteOffRecord, skuFromMenuItem } from "./stock-write-off-post.service";
import { stockPurposeFromLineOp } from "./stock-write-off-sku";

type Tx = PrismaClient | Prisma.TransactionClient | SatelliteTransactionClient;

async function businessDateForOrg(organizationId: string): Promise<Date> {
  const profile = await getFnbOrgProfile(organizationId);
  const key = currentBusinessDayKey(new Date(), profile.businessDayStart);
  return new Date(`${key}T12:00:00.000Z`);
}

type LineWithMenu = TicketLine & {
  menuItem?: { recipeSku?: string | null; plu?: string | null } | null;
};

export async function upsertStockWriteOffForLines(
  organizationId: string,
  ticketId: string,
  ticketOutletId: string,
  lines: LineWithMenu[],
  tx: Tx = prisma,
): Promise<void> {
  const timing = await resolveFnbStockWriteOffTiming(organizationId);
  if (timing === "DISABLED" || timing === "LEGACY_PAY") return;

  const businessDate = await businessDateForOrg(organizationId);
  for (const line of lines) {
    if (line.kitchenStatus === "VOID") continue;
    const kitchenOutletId = stockOutletIdForTicketLine(line, ticketOutletId);
    const outlet = await tx.outlet.findFirst({
      where: { id: kitchenOutletId, organizationId },
    });
    const sku = skuFromMenuItem(line.menuItem);
    await tx.fnbStockWriteOffRecord.upsert({
      where: {
        organizationId_ticketLineId: { organizationId, ticketLineId: line.id },
      },
      create: {
        organizationId,
        ticketLineId: line.id,
        ticketId,
        kitchenOutletId,
        warehouseCode: outlet?.financeWarehouseCode ?? null,
        sku,
        qty: line.qty,
        description: line.description,
        purpose: stockPurposeFromLineOp(line.lineOp),
        businessDate,
        status: sku ? "PENDING" : "NEEDS_SKU_MAPPING",
      },
      update: {
        kitchenOutletId,
        warehouseCode: outlet?.financeWarehouseCode ?? null,
        sku: sku ?? undefined,
        qty: line.qty,
        description: line.description,
        purpose: stockPurposeFromLineOp(line.lineOp),
        status: sku ? "PENDING" : "NEEDS_SKU_MAPPING",
      },
    });
  }
}

export async function cancelStockWriteOffForLine(organizationId: string, ticketLineId: string) {
  await prisma.fnbStockWriteOffRecord.updateMany({
    where: {
      organizationId,
      ticketLineId,
      status: { in: ["PENDING", "NEEDS_SKU_MAPPING", "POST_FAILED"] },
    },
    data: { status: "CANCELLED" },
  });
}

export async function enqueueUnsentLinesOnTicketClose(
  organizationId: string,
  ticketId: string,
  ticketOutletId: string,
  lines: LineWithMenu[],
  tx: Tx = prisma,
) {
  const neverFired = lines.filter((l) => l.kitchenStatus === "NEW");
  if (neverFired.length === 0) return;
  await upsertStockWriteOffForLines(organizationId, ticketId, ticketOutletId, neverFired, tx);
}

export async function postImmediateStockOnTicketClose(
  organizationId: string,
  ticketId: string,
  paymentMethod: string,
  amountAzn: number,
): Promise<void> {
  const timing = await resolveFnbStockWriteOffTiming(organizationId);
  if (timing === "LEGACY_PAY") {
    await dispatchStockConsumptionIfEnabled(ticketId, paymentMethod, amountAzn);
    await prisma.fnbStockWriteOffRecord.updateMany({
      where: { organizationId, ticketId },
      data: { status: "LEGACY_PAY_MARKED", postedAt: new Date() },
    });
    return;
  }
  if (timing !== "IMMEDIATE") return;

  const records = await prisma.fnbStockWriteOffRecord.findMany({
    where: {
      organizationId,
      ticketId,
      status: { in: ["PENDING", "NEEDS_SKU_MAPPING", "POST_FAILED"] },
    },
  });
  for (const record of records) {
    if (record.status === "NEEDS_SKU_MAPPING") continue;
    const outlet = await prisma.outlet.findFirst({
      where: { id: record.kitchenOutletId, organizationId },
    });
    if (!outlet) continue;
  const outcome = await postStockWriteOffRecord(record, outlet);
    await prisma.fnbStockWriteOffRecord.update({
      where: { id: record.id },
      data: {
        status: outcome,
        postedAt: outcome === "POSTED" || outcome === "POSTED_LOCAL" ? new Date() : undefined,
        lastError: outcome === "POST_FAILED" ? "post_failed" : null,
      },
    });
  }
}

export async function listPendingSkuMapping(organizationId: string) {
  return prisma.fnbStockWriteOffRecord.findMany({
    where: { organizationId, status: "NEEDS_SKU_MAPPING" },
    orderBy: { businessDate: "desc" },
    take: 200,
  });
}

export async function remapStockWriteOffSku(
  organizationId: string,
  recordId: string,
  resolvedSku: string,
) {
  const sku = resolvedSku.trim();
  if (!sku) throw new Error("sku required");
  await prisma.fnbStockWriteOffRecord.updateMany({
    where: { id: recordId, organizationId, status: "NEEDS_SKU_MAPPING" },
    data: { resolvedSku: sku, status: "PENDING" },
  });
}

export async function retryStockWriteOffRecords(organizationId: string, ids: string[]) {
  const timing = await resolveFnbStockWriteOffTiming(organizationId);
  const records = await prisma.fnbStockWriteOffRecord.findMany({
    where: {
      organizationId,
      id: { in: ids },
      status: { in: ["PENDING", "POST_FAILED", "NEEDS_SKU_MAPPING"] },
    },
  });
  let posted = 0;
  for (const record of records) {
    if (record.status === "NEEDS_SKU_MAPPING" && !record.resolvedSku) continue;
    const outlet = await prisma.outlet.findFirst({
      where: { id: record.kitchenOutletId, organizationId },
    });
    if (!outlet) continue;
    const outcome = await postStockWriteOffRecord(record, outlet);
    if (timing === "NIGHT_AUDIT" && outcome !== "NEEDS_SKU_MAPPING") {
      continue;
    }
    await prisma.fnbStockWriteOffRecord.update({
      where: { id: record.id },
      data: {
        status: outcome,
        postedAt: outcome === "POSTED" || outcome === "POSTED_LOCAL" ? new Date() : undefined,
      },
    });
    if (outcome === "POSTED" || outcome === "POSTED_LOCAL") posted += 1;
  }
  return posted;
}