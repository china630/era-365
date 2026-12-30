export function shouldOpenBrowserPrecheck(
  payload: { printJobId?: string | null; queued?: boolean } | null | undefined,
): boolean {
  if (payload?.printJobId) return false;
  if (payload?.queued === true) return false;
  return true;
}

/** Browser adisyon after precheck — skip when server already queued a print job (PR #256). */
export function openPrecheckBrowserPrint(
  ticketId: string,
  payload: { printJobId?: string | null; queued?: boolean } | null | undefined,
): void {
  if (!shouldOpenBrowserPrecheck(payload)) return;
  if (typeof window === "undefined") return;
  window.open(`/print/adisyon/${ticketId}`, "_blank", "noopener,noreferrer");
}