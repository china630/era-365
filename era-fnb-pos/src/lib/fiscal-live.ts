/** Installation-level fiscal live gate (see satellite-kit assertLiveFiscalReady). */
export function eraFiscalLiveEnabled(): boolean {
  return process.env.ERA_FISCAL_LIVE === "true";
}