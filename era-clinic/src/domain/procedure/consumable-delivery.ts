/** How a clinic posts consumables. AUTO is the historical split. */

export type ConsumableDeliverySetting = "AUTO" | "NIGHT_AUDIT" | "DIRECT";
export type ResolvedConsumableDelivery = "NIGHT_AUDIT" | "DIRECT";

export function parseConsumableDeliverySetting(value: string | null | undefined): ConsumableDeliverySetting {
  if (value === "NIGHT_AUDIT" || value === "DIRECT" || value === "AUTO") return value;
  return "AUTO";
}

/** Night audit owns stock. The revenue event must not carry the same lines. */
export function procedureRevenueEventLines<T>(delivery: ResolvedConsumableDelivery, lines: T[]): T[] {
  return delivery === "NIGHT_AUDIT" ? [] : lines;
}

/**
 * Department clinics skip the revenue event. DIRECT still has to post stock,
 * so it uses the stock-only event. Standalone DIRECT already posts stock on the revenue event.
 */
export function shouldPublishDirectStockEvent(
  delivery: ResolvedConsumableDelivery,
  department: boolean,
  lineCount: number,
): boolean {
  return delivery === "DIRECT" && department && lineCount > 0;
}

/**
 * AUTO + department clinic → hotel night audit.
 * AUTO + standalone clinic → finance event.
 * An explicit setting wins.
 */
export function resolveConsumableDeliveryMode(
  setting: ConsumableDeliverySetting,
  department: boolean,
): ResolvedConsumableDelivery {
  if (setting === "NIGHT_AUDIT") return "NIGHT_AUDIT";
  if (setting === "DIRECT") return "DIRECT";
  return department ? "NIGHT_AUDIT" : "DIRECT";
}

export type ConsumableUsagePlan = {
  organizationId: string;
  idempotencyKey: string;
  serviceKind: string;
  serviceId: string;
  sourceEntityType: string;
  sourceEntityId: string;
  sku: string;
  qty: number;
  basis: string;
  deliveryMode: ResolvedConsumableDelivery;
  businessDate: string | null;
};

export function planConsumableUsageRows(input: {
  organizationId: string;
  serviceKind: string;
  serviceId: string;
  sourceEntityType: string;
  sourceEntityId: string;
  deliveryMode: ResolvedConsumableDelivery;
  businessDate: string | null;
  lines: Array<{ sku?: string | null; qty?: number | null; basis?: string | null }>;
  keyForIndex: (index: number) => string;
}): ConsumableUsagePlan[] {
  const rows: ConsumableUsagePlan[] = [];
  let index = 0;
  for (const line of input.lines) {
    const sku = line.sku?.trim();
    const qty = Number(line.qty);
    if (!sku || !(qty > 0)) continue;
    rows.push({
      organizationId: input.organizationId,
      idempotencyKey: input.keyForIndex(index),
      serviceKind: input.serviceKind,
      serviceId: input.serviceId,
      sourceEntityType: input.sourceEntityType,
      sourceEntityId: input.sourceEntityId,
      sku,
      qty,
      basis: line.basis?.trim() || "PER_SERVICE",
      deliveryMode: input.deliveryMode,
      businessDate: input.businessDate,
    });
    index += 1;
  }
  return rows;
}
