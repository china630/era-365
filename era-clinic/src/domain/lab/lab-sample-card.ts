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
