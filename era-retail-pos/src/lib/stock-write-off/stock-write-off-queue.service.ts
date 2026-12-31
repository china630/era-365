import { prisma } from "@/lib/prisma";
import { resolveRetailStockWriteOffTiming } from "./stock-write-off-timing.service";

type PaidLine = { id: string; plu?: string | null; barcode?: string | null; qty: number };

export async function upsertRetailStockWriteOffOnPay(input: {
  organizationId: string;
  receiptId: string;
  lines: PaidLine[];
}): Promise<void> {
  const timing = await resolveRetailStockWriteOffTiming(input.organizationId);
  if (timing.hasOrchestratorPolicy && timing.effective === "DISABLED") return;

  const markLegacy = !timing.hasOrchestratorPolicy || timing.effective === "LEGACY_PAY";
  const markPosted =
    timing.hasOrchestratorPolicy &&
    (timing.effective === "IMMEDIATE" || timing.effective === "NIGHT_AUDIT");

  for (const line of input.lines) {
    const sku = line.plu?.trim() || line.barcode?.trim();
    if (!sku) continue;
    const status = markLegacy ? "LEGACY_PAY_MARKED" : markPosted ? "POSTED" : "PENDING";
    await prisma.retailStockWriteOffRecord.upsert({
      where: {
        organizationId_receiptLineId: {
          organizationId: input.organizationId,
          receiptLineId: line.id,
        },
      },
      create: {
        organizationId: input.organizationId,
        receiptId: input.receiptId,
        receiptLineId: line.id,
        sku,
        qty: line.qty,
        status,
        postedAt: status === "POSTED" || status === "LEGACY_PAY_MARKED" ? new Date() : undefined,
      },
      update: {
        sku,
        qty: line.qty,
        status,
        postedAt: status === "POSTED" || status === "LEGACY_PAY_MARKED" ? new Date() : undefined,
      },
    });
  }
}