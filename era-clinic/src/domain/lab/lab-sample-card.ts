/** Same sample id stays on the order that already accepted an earlier row. */
export function preferOrderForSample<T extends { id: string }>(
  candidates: T[],
  sampleOrderId: string | null | undefined,
): { order: T | null; pinned: boolean } {
  if (!sampleOrderId) return { order: null, pinned: false };
  const hit = candidates.find((c) => c.id === sampleOrderId) ?? null;
  return { order: hit, pinned: Boolean(hit) };
}

export type SampleRow = { sampleKey?: string | null; analyteCode?: string | null; deviceCode: string };

export type UnrecognizedHostPanel = {
  orderId?: string | null;
  readOnly?: boolean;
  itemStatus?: string;
  analytes: Array<{ rawResultId?: string | null }>;
};

/**
 * Where an unrecognised raw is shown. A sample that already sits on a panel stays there.
 * Otherwise an order hint, then any open lab panel, so a fully unrecognised sample
 * with an order is still on the board.
 */
export function pickUnrecognizedHost<P extends UnrecognizedHostPanel>(
  panels: P[],
  raw: { sampleGroup: string; labOrderIdHint?: string | null },
  sampleGroupOfRawId: (id: string) => string,
): P | null {
  if (raw.sampleGroup) {
    const same = panels.find((p) =>
      p.analytes.some((a) => a.rawResultId && sampleGroupOfRawId(a.rawResultId) === raw.sampleGroup),
    );
    if (same) return same;
  }
  if (raw.labOrderIdHint) {
    const byOrder = panels.find((p) => p.orderId === raw.labOrderIdHint);
    if (byOrder) return byOrder;
  }
  const open = panels.filter((p) => p.orderId && !p.readOnly && p.itemStatus !== "COMPLETED");
  return open[0] ?? null;
}

/** Orphans with the same sample key share one unordered card. */
export function groupOrphansBySample<T extends SampleRow>(rows: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = (row.sampleKey || "").trim() || "none";
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  return groups;
}
