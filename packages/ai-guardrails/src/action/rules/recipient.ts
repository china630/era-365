import type { GuardContext, ToolCallPayload } from "../../types";

/** Outbound messages must target the bound conversation recipient only (ADR §12.2.7). */
export function recipientViolation(ctx: GuardContext, payload: ToolCallPayload): string | null {
  if (payload.actionType !== "message_send") return null;
  const boundRecipient = payload.targetId ?? ctx.conversationRecipientId;
  const to = payload.params?.recipientId ?? payload.params?.to;
  if (typeof to !== "string" || !to.trim()) return null;
  if (!boundRecipient) return "RECIPIENT_UNBOUND";
  if (to !== boundRecipient) return "RECIPIENT_NOT_IN_DIALOG";
  return null;
}