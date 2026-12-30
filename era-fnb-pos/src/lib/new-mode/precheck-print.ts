export type PrecheckPrintPayload = {
  printJobId?: string | null;
  printerConfigured?: boolean | null;
  queued?: boolean;
};

export function shouldOpenBrowserPrecheck(
  payload: PrecheckPrintPayload | null | undefined,
): boolean {
  if (payload?.printerConfigured === true) return false;
  if (payload?.printJobId) return false;
  if (payload?.queued === true) return false;
  return true;
}

/** Browser adisyon after precheck when outlet has no configured precheck printer. */
export function openPrecheckBrowserPrint(
  ticketId: string,
  payload: PrecheckPrintPayload | null | undefined,
): void {
  if (!shouldOpenBrowserPrecheck(payload)) return;
  if (typeof window === "undefined") return;
  window.open(`/print/adisyon/${ticketId}`, "_blank", "noopener,noreferrer");
}