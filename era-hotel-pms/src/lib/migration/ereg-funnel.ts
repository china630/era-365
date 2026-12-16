/** e-regv2 application funnel. Check-in only queues; nothing is sent until an operator confirms. */

export const HOTEL_MIGRATION_SKU = "hotel_migration_pro";

export const EREG_FUNNEL_STATUSES = [
  "TO_SEND",
  "SUBMITTED",
  "ACTIVE",
  "REJECTED",
  "NEEDS_TERMINATION",
  "TERMINATED",
  "CANCELLED",
] as const;

export type EregFunnelStatus = (typeof EREG_FUNNEL_STATUSES)[number];

const OPEN_FOR_QUEUE: ReadonlySet<EregFunnelStatus> = new Set([
  "TO_SEND",
  "SUBMITTED",
  "ACTIVE",
  "REJECTED",
  "NEEDS_TERMINATION",
]);

export function migrationSkuActive(modules: readonly string[] | null | undefined): boolean {
  if (!modules) return false;
  return modules.some((key) => key === HOTEL_MIGRATION_SKU || key === "migration_pro");
}

/** Citizenship other than AZ. Missing citizenship is not treated as foreign. */
export function isForeignNationality(nationality: string | null | undefined): boolean {
  const code = (nationality ?? "").trim().toUpperCase();
  if (!code || code === "AZ" || code === "AZE") return false;
  return true;
}

export type CheckInGuest = {
  guestId: string;
  nationality: string | null;
  openStatus: EregFunnelStatus | null;
};

export function planCheckInEnqueue(input: {
  skuActive: boolean;
  guests: readonly CheckInGuest[];
}): Array<{ guestId: string; status: "TO_SEND" }> {
  if (!input.skuActive) return [];
  const out: Array<{ guestId: string; status: "TO_SEND" }> = [];
  for (const guest of input.guests) {
    if (!isForeignNationality(guest.nationality)) continue;
    if (guest.openStatus && OPEN_FOR_QUEUE.has(guest.openStatus)) continue;
    out.push({ guestId: guest.guestId, status: "TO_SEND" });
  }
  return out;
}

/** Live portal rows need Bitirmək after check-out. A queue row that was never sent stays TO_SEND. */
export function planCheckOut(status: EregFunnelStatus | null): EregFunnelStatus | null {
  if (status === "SUBMITTED" || status === "ACTIVE") return "NEEDS_TERMINATION";
  return status;
}

/**
 * Portal status codes: 1 active, 2/3 submitted, 4 rejected, 7 cancelled, 10 terminated.
 * NEEDS_TERMINATION stays until the portal itself reports 10 or 7.
 */
export function funnelFromPortalCode(
  code: number,
  current: EregFunnelStatus,
): EregFunnelStatus {
  if (code === 10) return "TERMINATED";
  if (code === 7) return "CANCELLED";
  if (code === 4) return "REJECTED";
  if (current === "NEEDS_TERMINATION") return "NEEDS_TERMINATION";
  if (code === 1) return "ACTIVE";
  if (code === 2 || code === 3) return "SUBMITTED";
  if (code === 0) return current === "TO_SEND" ? "TO_SEND" : current;
  return current;
}

export function portalCodeForCommand(command: "terminate" | "cancel"): 10 | 7 {
  return command === "terminate" ? 10 : 7;
}
