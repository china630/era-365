/** Pure helpers for kitchen / waiter UI (spec §23). */

export const KDS_VOID_ACK_MARKER = "kds:void-ack";

export type KitchenUiStatus = "FIRED" | "IN_PREP" | "DONE" | "SERVED" | "VOID" | "CANCELLED";

export function kitchenStatusLabelKey(
  status: string,
  servedAt?: string | Date | null,
): string {
  if (servedAt) return "kitchenStatusServed";
  if (status === "FIRED") return "kitchenStatusFired";
  if (status === "IN_PREP") return "kitchenStatusInPrep";
  if (status === "DONE") return "kitchenStatusDone";
  if (status === "VOID") return "kitchenStatusCancelled";
  return "kitchenStatusUnknown";
}

export function isScheduledLineHidden(
  scheduledFireAt: string | Date | null | undefined,
  nowMs: number,
): boolean {
  if (!scheduledFireAt) return false;
  const ms = Date.parse(
    typeof scheduledFireAt === "string" ? scheduledFireAt : scheduledFireAt.toISOString(),
  );
  return Number.isFinite(ms) && ms > nowMs;
}

export function kdsVoidLineVisible(line: {
  kitchenStatus: string;
  firedAt?: string | Date | null;
  notes?: string | null;
}): boolean {
  if (line.kitchenStatus !== "VOID") return false;
  if (!line.firedAt) return false;
  if (line.notes?.includes(KDS_VOID_ACK_MARKER)) return false;
  return true;
}

export function isWaiterRoleCode(role: string | undefined | null): boolean {
  if (!role) return false;
  const r = role.toUpperCase();
  return r === "FB_WAITER" || r === "WAITER";
}

export function isCashierOrManagerRole(role: string | undefined | null): boolean {
  if (!role) return false;
  const r = role.toUpperCase();
  return (
    r === "FB_CASHIER" ||
    r === "CASHIER" ||
    r === "FB_MANAGER" ||
    r === "MANAGER" ||
    r === "BUSINESS_OWNER"
  );
}

export function shortTicketRef(ticketId: string): string {
  const trimmed = ticketId.trim();
  if (trimmed.length <= 8) return trimmed;
  return trimmed.slice(-8).toUpperCase();
}