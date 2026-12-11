type Toast = (key: string, values?: Record<string, string | number>) => string;

/** Localized desk copy for a rate-restriction 409. Null when the body is another error. */
export function rateRestrictionToast(t: Toast, body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const row = body as { code?: unknown; date?: unknown; nights?: unknown; limit?: unknown };
  const code = String(row.code ?? '');
  const date = String(row.date ?? '');
  const nights = Number(row.nights ?? 0);
  const limit = Number(row.limit ?? 0);
  if (code === 'RATE_STOP_SELL') return t('rateStopSellToast', { date });
  if (code === 'CLOSED_TO_ARRIVAL') return t('closedToArrivalToast', { date });
  if (code === 'CLOSED_TO_DEPARTURE') return t('closedToDepartureToast', { date });
  if (code === 'MIN_STAY') return t('minStayToast', { limit, nights });
  if (code === 'MAX_STAY') return t('maxStayToast', { limit, nights });
  return null;
}
