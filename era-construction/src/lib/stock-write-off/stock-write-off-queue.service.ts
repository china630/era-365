import { prisma } from "@/lib/prisma";
import { resolveConstructionStockWriteOffTiming } from "./stock-write-off-timing.service";

export async function enqueueConstructionStockWriteOffLine(input: {
  organizationId: string;
  sourceRef: string;
  sku: string;
  qty: number;
}): Promise<void> {
  const timing = await resolveConstructionStockWriteOffTiming(input.organizationId);
  if (!timing.hasOrchestratorPolicy || timing.effective === "DISABLED") return;
  await prisma.satelliteAuditLog.create({
    data: {
      organizationId: input.organizationId,
      action: "stock_write_off.queued",
      entityType: "construction_material",
      entityId: input.sourceRef,
      metadataJson: JSON.stringify({ sku: input.sku, qty: input.qty, timing: timing.effective }),
    },
  });
}
