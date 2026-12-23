/** Asia/Baku calendar day for an ISO timestamp. */
export function ymdInTz(iso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

/**
 * Same window as Lövhə / clinic board: one day when start equals today,
 * otherwise inclusive from start through end (toolbar «through today»).
 */
export function receivedInBoardWindow(
  receivedAt: string | undefined | null,
  startYmd: string,
  todayYmd: string,
  tz: string,
): boolean {
  if (!receivedAt || !startYmd) return true;
  const ymd = ymdInTz(receivedAt, tz);
  const endYmd = startYmd < todayYmd ? todayYmd : startYmd;
  return ymd >= startYmd && ymd <= endYmd;
}