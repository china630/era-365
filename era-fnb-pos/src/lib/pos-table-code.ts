/** Pure helpers for POS table codes and floor grid layout (outlet-wide unique `code`). */

const GRID_COLS = 6;
const GRID_STEP_PX = 120;

/** Trailing digits of a table code (`01` → 1, `T-01` → 1). */
export function parseTableNumericSuffix(code: string): number | null {
  const trimmed = code.trim();
  const match = trimmed.match(/(\d+)\s*$/);
  if (!match) return null;
  const n = Number.parseInt(match[1], 10);
  return Number.isFinite(n) ? n : null;
}

/** Shared non-numeric prefix when every code matches `prefix + digits` (e.g. `T-` from `T-01`). */
export function inferTableCodePrefix(codes: string[]): string {
  if (codes.length === 0) return "";
  const prefixes = new Set<string>();
  for (const raw of codes) {
    const code = raw.trim();
    if (!code) continue;
    if (/^\d+$/.test(code)) {
      prefixes.add("");
      continue;
    }
    const match = code.match(/^(.+?)(\d+)$/);
    prefixes.add(match ? match[1] : "");
  }
  if (prefixes.size === 1) return [...prefixes][0] ?? "";
  if (prefixes.has("")) return "";
  return "";
}

/** Pad width inferred from existing codes (`01` / `T-01` → 2 when zero-padded). */
export function inferTableCodePadWidth(codes: string[], prefix: string): number {
  let width = 0;
  for (const raw of codes) {
    const code = raw.trim();
    if (!code) continue;
    if (prefix) {
      if (!code.startsWith(prefix)) continue;
      const suffix = code.slice(prefix.length);
      if (/^0\d+$/.test(suffix)) width = Math.max(width, suffix.length);
      continue;
    }
    if (/^0\d+$/.test(code)) width = Math.max(width, code.length);
  }
  return width;
}

export function formatTableCodeNumber(value: number, prefix: string, padWidth: number): string {
  const num =
    padWidth > 0 ? String(value).padStart(padWidth, "0") : String(value);
  return `${prefix}${num}`;
}

export function maxNumericTableCode(codes: Iterable<string>): number {
  let max = 0;
  for (const code of codes) {
    const n = parseTableNumericSuffix(code);
    if (n != null) max = Math.max(max, n);
  }
  return max;
}

/** Next unused `code` in the outlet (outlet-wide uniqueness). */
export function nextFreeTableCode(
  existingCodes: Iterable<string>,
  options?: { startFrom?: number },
): string {
  const codes = [...existingCodes].map((c) => c.trim()).filter(Boolean);
  const set = new Set(codes);
  const prefix = inferTableCodePrefix(codes);
  const padWidth = inferTableCodePadWidth(codes, prefix);
  let n = options?.startFrom ?? maxNumericTableCode(codes) + 1;
  for (let guard = 0; guard < 50_000; guard += 1) {
    const candidate = formatTableCodeNumber(n, prefix, padWidth);
    if (!set.has(candidate)) return candidate;
    n += 1;
  }
  throw new Error("No free table code");
}

export function gridSlotPosition(slotIndex: number): { posX: number; posY: number } {
  const row = Math.floor(slotIndex / GRID_COLS);
  const col = slotIndex % GRID_COLS;
  return { posX: col * GRID_STEP_PX, posY: row * GRID_STEP_PX };
}

/** Next `count` free grid cells (6 per row, 120px step). */
export function allocateGridPositions(
  existing: Array<{ posX: number; posY: number }>,
  count: number,
): Array<{ posX: number; posY: number }> {
  const occupied = new Set(existing.map((t) => `${t.posX},${t.posY}`));
  const slots: Array<{ posX: number; posY: number }> = [];
  let slotIndex = 0;
  while (slots.length < count) {
    const { posX, posY } = gridSlotPosition(slotIndex);
    const key = `${posX},${posY}`;
    if (!occupied.has(key)) {
      slots.push({ posX, posY });
      occupied.add(key);
    }
    slotIndex += 1;
  }
  return slots;
}

export const POS_TABLE_GRID = { cols: GRID_COLS, stepPx: GRID_STEP_PX } as const;