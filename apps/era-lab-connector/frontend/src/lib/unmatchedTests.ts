/** Recognized tests over the whole packet (recognized + still unrecognized). */
export function unmatchedTestsFraction(row: {
  sentCount?: number | null;
  remainingCount?: number | null;
  count?: number | null;
}): string {
  if (row.sentCount != null || row.remainingCount != null) {
    const sent = row.sentCount ?? 0;
    const remaining = row.remainingCount ?? 0;
    return `${sent}/${sent + remaining}`;
  }
  return String(row.count ?? '—');
}
