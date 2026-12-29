/** Merge care-team presence for one episode; reuse `prev` when unchanged (avoids parent re-render loops). */
export function mergeCareTeamPresence(
  prev: Record<string, boolean>,
  episodeId: string,
  count: number,
): Record<string, boolean> {
  const next = count > 0;
  if (prev[episodeId] === next) return prev;
  return { ...prev, [episodeId]: next };
}