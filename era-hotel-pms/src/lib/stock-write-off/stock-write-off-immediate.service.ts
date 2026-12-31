import { stockWriteOffDedupeKey, SATELLITE_STOCK_WRITE_OFF_KEYS } from "@era/satellite-kit";
import { hotelDateKey } from "@/lib/hotel-calendar";
import { dispatchNightAuditClosed } from "@/lib/integration/event-dispatcher";
import { getCurrentBusinessDate } from "@/lib/services/business-date.service";
import { resolveHotelStockWriteOffTiming } from "./stock-write-off-timing.service";

type QtyPurpose = "housekeeping" | "sale";

/** Posts a single qty line immediately when orchestrator policy is IMMEDIATE (§28). */
export async function postHotelStockQtyImmediate(input: {
  organizationId: string;
  sourceLineId: string;
  sku: string;
  qty: number;
  purpose: QtyPurpose;
  warehouseCode?: string;
}): Promise<void> {
  const timing = await resolveHotelStockWriteOffTiming(input.organizationId);
  if (!timing.hasOrchestratorPolicy || timing.effective !== "IMMEDIATE") return;
  if (!input.sku.trim() || !Number.isFinite(input.qty) || input.qty === 0) return;

  const dedupeId = stockWriteOffDedupeKey(
    input.organizationId,
    SATELLITE_STOCK_WRITE_OFF_KEYS.HOTEL,
    input.sourceLineId,
  );
  const businessDate = hotelDateKey(await getCurrentBusinessDate());
  await dispatchNightAuditClosed({
    businessDate,
    nightAuditId: `immediate:${dedupeId}`,
    qtyLines: [
      {
        sku: input.sku.trim(),
        qty: input.qty,
        warehouseCode: input.warehouseCode?.trim() ?? "",
        purpose: input.purpose,
      },
    ],
    paymentLines: [],
  });
}