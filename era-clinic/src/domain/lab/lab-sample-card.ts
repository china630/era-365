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
 * An unrecognised code stays on the panel that already holds a recognised row of the
 * same sample. A sample with no recognised code is not placed on a patient panel.
 */
export function pickUnrecognizedHost<P extends UnrecognizedHostPanel>(
  panels: P[],
  raw: { sampleGroup: string; labOrderIdHint?: string | null },
  sampleGroupOfRawId: (id: string) => string,
): P | null {
  if (!raw.sampleGroup) return null;
  return (
    panels.find((p) =>
      p.analytes.some((a) => a.rawResultId && sampleGroupOfRawId(a.rawResultId) === raw.sampleGroup),
    ) ?? null
  );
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
