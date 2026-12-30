import { SATELLITE_FB_STOCK_CONSUMPTION_COMPLETED } from "@era/contracts";
import type { Prisma } from "@prisma/client";
import { dispatchSatelliteEvent } from "@/lib/dispatch-satellite-event";
import { getFnbSetting } from "@/lib/fnb-settings";
import { isArtificialLineSku, resolveStockSku } from "./stock-write-off-sku";

export async function postStockWriteOffRecord(
  record: {
    id: string;
    organizationId: string;
    ticketId: string;
    ticketLineId: string;
    kitchenOutletId: string;
    warehouseCode: string | null;
    sku: string | null;
    resolvedSku: string | null;
    qty: Prisma.Decimal;
    description: string;
  },
  outlet: { id: string; code: string },
): Promise<"POSTED" | "POSTED_LOCAL" | "NEEDS_SKU_MAPPING" | "POST_FAILED"> {
  const sku = (record.resolvedSku ?? record.sku)?.trim() ?? null;
  if (!sku || isArtificialLineSku(sku)) {
    return "NEEDS_SKU_MAPPING";
  }
  const webhook = (
    await getFnbSetting("stock.externalWarehouseUrl", { org: record.organizationId })
  )?.trim();
  if (webhook) {
    try {
      const res = await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: record.organizationId,
          outletCode: outlet.code,
          ticketId: record.ticketId,
          ticketLineId: record.ticketLineId,
          sku,
          qty: Number(record.qty),
          warehouseCode: record.warehouseCode ?? undefined,
        }),
      });
      if (!res.ok) return "POST_FAILED";
      return "POSTED_LOCAL";
    } catch {
      return "POST_FAILED";
    }
  }
  try {
    await dispatchSatelliteEvent({
      type: SATELLITE_FB_STOCK_CONSUMPTION_COMPLETED,
      payload: {
        ticketId: record.ticketId,
        outletId: record.kitchenOutletId,
        outletCode: outlet.code,
        paymentMethod: "STOCK_WRITE_OFF",
        amountAzn: 0,
        currency: "AZN",
        lines: [{ sku, qty: Number(record.qty), description: record.description }],
      },
    });
    return "POSTED";
  } catch {
    return "POST_FAILED";
  }
}

export function skuFromMenuItem(menuItem?: { recipeSku?: string | null; plu?: string | null } | null) {
  return resolveStockSku(menuItem);
}