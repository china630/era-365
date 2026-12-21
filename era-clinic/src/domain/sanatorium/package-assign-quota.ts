export const BATH_TRANSFER_PREFIX = "XFER-";

export function foldHay(s: string): string {
  return s
    .toLowerCase()
    .replace(/ə/g, "e")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ç/g, "c")
    .replace(/ğ/g, "g");
}

export function isBathTransferQuota(code: string): boolean {
  return code.trim().toUpperCase().startsWith(BATH_TRANSFER_PREFIX);
}

export function bathTransferSku(code: string): string {
  const parsed = parseTransferQuota(code);
  return parsed ? parsed.sku : code;
}

/** `XFER-{from}--{sku}`. `from` is the replaced block; the daily cap spends that block. */
export function transferQuotaCode(fromCode: string, sku: string): string {
  return `${BATH_TRANSFER_PREFIX}${fromCode.trim()}--${sku.trim()}`;
}

export function bathTransferQuotaCode(sku: string): string {
  return `${BATH_TRANSFER_PREFIX}${sku.trim()}`;
}

export function parseTransferQuota(
  code: string,
): { fromCode: string; sku: string } | null {
  if (!isBathTransferQuota(code)) return null;
  const rest = code.trim().slice(BATH_TRANSFER_PREFIX.length);
  const sep = rest.indexOf("--");
  if (sep < 0) return { fromCode: "", sku: rest };
  return { fromCode: rest.slice(0, sep), sku: rest.slice(sep + 2) };
}

/**
 * Block whose daily cap this quota line spends.
 * `XFER-{from}--{sku}` returns `from` (the replaced block), even when the
 * substitute SKU is not a member of that block.
 * A legacy `XFER-{sku}` with no predecessor uses the target SKU's first block.
 * A non-transfer line spends its own code.
 */
export function capBlockOfQuota(
  quotaCode: string,
  blocksByProcedure?: ReadonlyMap<string, readonly string[]>,
  procedureCode?: string,
): string | null {
  const parsed = parseTransferQuota(quotaCode);
  if (!parsed) return quotaCode;
  const from = parsed.fromCode.trim();
  if (from) return from;
  const sku = (parsed.sku || procedureCode || "").trim();
  if (!sku) return null;
  const blocks = blocksByProcedure?.get(sku) ?? [];
  return blocks[0] ?? null;
}

/** How many PROPOSED/SCHEDULED XFER seats to cancel when shrinking quotaTotal to nextTotal. */
export function transferReturnCancelNeed(liveCount: number, nextTotal: number): number {
  return Math.max(0, liveCount - Math.max(0, nextTotal));
}

/**
 * Card envelope «Konvert: used/max». Max is the source line plus its XFER children.
 * After recalc those two totals sum to the original knot (a transferred unit is not on both).
 */
export function bathTransferEnvelope(input: {
  sourceQuotaTotal: number;
  sourceRemaining: number;
  childQuotaTotals: readonly number[];
}): { max: number; used: number; childTotal: number } {
  const childTotal = input.childQuotaTotals.reduce((sum, qty) => sum + qty, 0);
  const max = input.sourceQuotaTotal + childTotal;
  return { max, used: max - input.sourceRemaining, childTotal };
}

export function isParaffinQuotaLine(code: string, name?: string | null): boolean {
  if (isBathTransferQuota(code)) return false;
  return /parafin|paraffin/.test(foldHay(`${code} ${name ?? ""}`));
}

export function isReplaceableQuotaLine(code: string, name?: string | null): boolean {
  return isBathQuotaLine(code, name) || isParaffinQuotaLine(code, name);
}

/** Unused bath / naftalan / application quota that can move to another package SKU. */
export function isBathQuotaLine(code: string, name?: string | null): boolean {
  if (isBathTransferQuota(code)) return false;
  const hay = foldHay(`${code} ${name ?? ""}`);
  return /vann|bath|naftalan|aplikasiya|iod|yod.?brom|4.?kam|four.?chamber/.test(hay);
}
