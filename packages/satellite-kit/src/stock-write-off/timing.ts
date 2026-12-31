import type { StockWriteOffTimingMode } from "@era/contracts";
import { SATELLITE_STOCK_WRITE_OFF_KEYS } from "@era/contracts";

export type StockWriteOffTimingContext = {
  timingMode: StockWriteOffTimingMode;
  /** Hotel org runs night audit and F&B is department-linked or SHARED hub. */
  nightAuditAvailable: boolean;
};

export function resolveActivePolicyTimingMode(
  policy: {
    timingMode: StockWriteOffTimingMode;
    pendingTimingMode?: StockWriteOffTimingMode | null;
    pendingEffectiveOn?: string | null;
  },
  todayBakuYmd: string,
): StockWriteOffTimingMode {
  if (
    policy.pendingTimingMode &&
    policy.pendingEffectiveOn &&
    todayBakuYmd >= policy.pendingEffectiveOn
  ) {
    return policy.pendingTimingMode;
  }
  return policy.timingMode;
}

export function resolveEffectiveStockWriteOffTiming(
  ctx: StockWriteOffTimingContext,
): Exclude<StockWriteOffTimingMode, "DEFAULT"> {
  if (ctx.timingMode === "DEFAULT") {
    return ctx.nightAuditAvailable ? "NIGHT_AUDIT" : "IMMEDIATE";
  }
  if (ctx.timingMode === "NIGHT_AUDIT" && !ctx.nightAuditAvailable) {
    return "IMMEDIATE";
  }
  return ctx.timingMode;
}

export function stockWriteOffDedupeKey(
  organizationId: string,
  satelliteKey: string,
  sourceLineId: string,
): string {
  return `${organizationId.trim()}|${satelliteKey.trim()}|${sourceLineId.trim()}`;
}

export function isFnbTicketLineExternalRef(externalRef: string | null | undefined): boolean {
  if (!externalRef?.trim()) return false;
  return /^[^:]+:[^:]+$/.test(externalRef.trim());
}

export { SATELLITE_STOCK_WRITE_OFF_KEYS };