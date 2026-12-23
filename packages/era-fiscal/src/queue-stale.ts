/** Drain may reclaim IN_FLIGHT rows older than this (ms). */
export function fiscalSaleInFlightStaleMs(env = process.env): number {
  const override = Number(env.ERA_FISCAL_QUEUE_IN_FLIGHT_STALE_MS);
  if (Number.isFinite(override) && override > 0) return override;
  return 120_000;
}