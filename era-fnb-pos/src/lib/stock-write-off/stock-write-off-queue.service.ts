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

const PRE_POST_STATUSES = ["PENDING", "NEEDS_SKU_MAPPING", "POST_FAILED"] as const;
const POSTED_STATUSES = ["POSTED", "POSTED_LOCAL", "LEGACY_PAY_MARKED"] as const;

export async function cancelStockWriteOffForLine(organizationId: string, ticketLineId: string) {
  const row = await prisma.fnbStockWriteOffRecord.findUnique({
    where: { organizationId_ticketLineId: { organizationId, ticketLineId } },
  });
  if (!row) return;
  if (POSTED_STATUSES.includes(row.status as (typeof POSTED_STATUSES)[number])) {
    await prisma.fnbStockWriteOffRecord.update({
      where: { id: row.id },
      data: { status: "POST_VOID_REVIEW", lastError: "void_after_post" },
    });
    return;
  }
  if (PRE_POST_STATUSES.includes(row.status as (typeof PRE_POST_STATUSES)[number])) {
    await prisma.fnbStockWriteOffRecord.update({
      where: { id: row.id },
      data: { status: "CANCELLED" },
    });
  }
}

export async function markStockWriteOffRefundReview(organizationId: string, ticketId: string) {
  await prisma.fnbStockWriteOffRecord.updateMany({
    where: {
      organizationId,
      ticketId,
      status: { in: [...POSTED_STATUSES] },
    },
    data: { status: "POST_VOID_REVIEW", lastError: "refund_after_post" },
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
    const applied = await prisma.fnbStockWriteOffRecord.updateMany({
      where: {
        id: record.id,
        organizationId,
        status: { in: ["PENDING", "POST_FAILED"] },
      },
      data: {
        status: outcome,
        postedAt: outcome === "POSTED" || outcome === "POSTED_LOCAL" ? new Date() : undefined,
        lastError: outcome === "POST_FAILED" ? "post_failed" : null,
      },
    });
    if (applied.count === 0) continue;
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
    if (record.status === "NEEDS_SKU_MAPPING" && record.resolvedSku) {
      await prisma.fnbStockWriteOffRecord.update({
        where: { id: record.id },
        data: { status: "PENDING" },
      });
      continue;
    }
    if (record.status === "NEEDS_SKU_MAPPING" && !record.resolvedSku) continue;
    if (timing === "NIGHT_AUDIT") continue;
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
        lastError: outcome === "POST_FAILED" ? "retry_failed" : null,
      },
    });
    if (outcome === "POSTED" || outcome === "POSTED_LOCAL") posted += 1;
  }
  return posted;
}