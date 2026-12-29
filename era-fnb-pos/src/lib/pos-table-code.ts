/** Pure helpers for POS table codes and floor grid layout (outlet-wide unique `code`). */

const GRID_COLS = 6;
const GRID_STEP_PX = 120;
const DEFAULT_TABLE_WIDTH = 96;
const DEFAULT_TABLE_HEIGHT = 96;

/** Trailing digits of a table code (`01` → 1, `T-01` → 1). */
export function parseTableNumericSuffix(code: string): number | null {
  const trimmed = code.trim();
  const match = trimmed.match(/(\d+)\s*$/);
  if (!match) return null;
  const n = Number.parseInt(match[1], 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * Prefix family for numeric table codes: `""` for plain digits, `T-` for `T-01`, `undefined` for non-numeric (`VIP`).
 */
export function tableCodeFamily(code: string): string | undefined {
  const trimmed = code.trim();
  if (!trimmed) return undefined;
  if (/^\d+$/.test(trimmed)) return "";
  const match = trimmed.match(/^(.+?)(\d+)$/);
  return match ? match[1] : undefined;
}

/** Pad width inferred from existing codes in one family (`01` / `T-01` → 2 when zero-padded). */
export function inferTableCodePadWidth(codes: string[], family: string): number {
  let width = 0;
  for (const raw of codes) {
    const code = raw.trim();
    if (!code || tableCodeFamily(code) !== family) continue;
    if (family) {
      const suffix = code.slice(family.length);
      if (/^0\d+$/.test(suffix)) width = Math.max(width, suffix.length);
      continue;
    }
    if (/^0\d+$/.test(code)) width = Math.max(width, code.length);
  }
  return width;
}

export function formatTableCodeNumber(value: number, family: string, padWidth: number): string {
  const num = padWidth > 0 ? String(value).padStart(padWidth, "0") : String(value);
  return `${family}${num}`;
}

export function maxNumericInFamily(codes: Iterable<string>, family: string): number {
  let max = 0;
  for (const code of codes) {
    if (tableCodeFamily(code) !== family) continue;
    const n = parseTableNumericSuffix(code);
    if (n != null) max = Math.max(max, n);
  }
  return max;
}

/** Family used when auto-assigning the next table code (most tables; tie → higher max suffix). */
export function inferPrimaryAutonumberFamily(codes: string[]): string {
  const stats = new Map<string, { count: number; max: number }>();
  for (const raw of codes) {
    const family = tableCodeFamily(raw);
    if (family === undefined) continue;
    const n = parseTableNumericSuffix(raw);
    if (n == null) continue;
    const row = stats.get(family) ?? { count: 0, max: 0 };
    row.count += 1;
    row.max = Math.max(row.max, n);
    stats.set(family, row);
  }
  if (stats.size === 0) return "";
  let bestFamily = "";
  let bestCount = -1;
  let bestMax = -1;
  for (const [family, { count, max }] of stats) {
    if (count > bestCount || (count === bestCount && max > bestMax)) {
      bestFamily = family;
      bestCount = count;
      bestMax = max;
    }
  }
  return bestFamily;
}

/** Exact code or same family + numeric suffix (e.g. `1` blocks `01`). */
export function isTableCodeSlotTaken(existingCodes: Iterable<string>, candidate: string): boolean {
  const codes = [...existingCodes].map((c) => c.trim()).filter(Boolean);
  const want = candidate.trim();
  if (codes.includes(want)) return true;
  const family = tableCodeFamily(want);
  const n = parseTableNumericSuffix(want);
  if (family === undefined || n == null) return false;
  for (const code of codes) {
    if (tableCodeFamily(code) !== family) continue;
    const en = parseTableNumericSuffix(code);
    if (en === n) return true;
  }
  return false;
}

/** Next unused `code` in the outlet for the primary (or given) family. */
export function nextFreeTableCode(
  existingCodes: Iterable<string>,
  options?: { startFrom?: number; family?: string },
): string {
  const codes = [...existingCodes].map((c) => c.trim()).filter(Boolean);
  const family = options?.family ?? inferPrimaryAutonumberFamily(codes);
  const familyCodes = codes.filter((c) => tableCodeFamily(c) === family);
  const padWidth = inferTableCodePadWidth(familyCodes.length > 0 ? familyCodes : codes, family);
  let n = options?.startFrom ?? maxNumericInFamily(codes, family) + 1;
  for (let guard = 0; guard < 50_000; guard += 1) {
    const candidate = formatTableCodeNumber(n, family, padWidth);
    if (!isTableCodeSlotTaken(codes, candidate)) return candidate;
    n += 1;
  }
  throw new Error("No free table code");
}

export function gridSlotPosition(slotIndex: number): { posX: number; posY: number } {
  const row = Math.floor(slotIndex / GRID_COLS);
  const col = slotIndex % GRID_COLS;
  return { posX: col * GRID_STEP_PX, posY: row * GRID_STEP_PX };
}

export type TableLayoutBox = {
  posX: number;
  posY: number;
  width: number;
  height: number;
};

function boxesOverlap(a: TableLayoutBox, b: TableLayoutBox): boolean {
  return (
    a.posX < b.posX + b.width &&
    a.posX + a.width > b.posX &&
    a.posY < b.posY + b.height &&
    a.posY + a.height > b.posY
  );
}

/** Next `count` placements that do not overlap existing table bounding boxes. */
export function allocateGridPositions(
  existing: TableLayoutBox[],
  count: number,
  newTableSize: { width: number; height: number } = {
    width: DEFAULT_TABLE_WIDTH,
    height: DEFAULT_TABLE_HEIGHT,
  },
): Array<{ posX: number; posY: number }> {
  const placed: TableLayoutBox[] = existing.map((b) => ({ ...b }));
  const slots: Array<{ posX: number; posY: number }> = [];
  let slotIndex = 0;
  while (slots.length < count) {
    const { posX, posY } = gridSlotPosition(slotIndex);
    const candidate: TableLayoutBox = {
      posX,
      posY,
      width: newTableSize.width,
      height: newTableSize.height,
    };
    const clashes = placed.some((b) => boxesOverlap(candidate, b));
    slotIndex += 1;
    if (!clashes) {
      slots.push({ posX, posY });
      placed.push(candidate);
    }
  }
  return slots;
}

export const POS_TABLE_GRID = { cols: GRID_COLS, stepPx: GRID_STEP_PX } as const;
export const POS_TABLE_DEFAULT_SIZE = {
  width: DEFAULT_TABLE_WIDTH,
  height: DEFAULT_TABLE_HEIGHT,
} as const;

/** @deprecated use inferPrimaryAutonumberFamily / tableCodeFamily */
export function inferTableCodePrefix(codes: string[]): string {
  return inferPrimaryAutonumberFamily(codes);
}

export function maxNumericTableCode(codes: Iterable<string>): number {
  return maxNumericInFamily(codes, inferPrimaryAutonumberFamily([...codes]));
}