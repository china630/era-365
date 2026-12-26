import type { GuardContext, ToolCallPayload } from "../../types";

function recipientFields(payload: ToolCallPayload): string[] {
  const raw = [
    payload.targetId,
    payload.params?.recipientId,
    payload.params?.to,
    payload.params?.recipient,
  ];
  return raw
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter(Boolean);
}

/** Outbound messages must target the bound conversation recipient only (ADR §12.2.7). */
export function recipientViolation(ctx: GuardContext, payload: ToolCallPayload): string | null {
  if (payload.actionType !== "message_send") return null;

  const dialogRecipient = ctx.conversationRecipientId?.trim();
  if (dialogRecipient) {
    for (const field of recipientFields(payload)) {
      if (field !== dialogRecipient) return "RECIPIENT_NOT_IN_DIALOG";
    }
    return null;
  }

  const boundRecipient = payload.targetId?.trim();
  const fields = recipientFields(payload).filter((f) => f !== boundRecipient);
  const explicitTo = payload.params?.recipientId ?? payload.params?.to ?? payload.params?.recipient;
  const to = typeof explicitTo === "string" ? explicitTo.trim() : "";
  if (!to) return null;
  if (!boundRecipient) return "RECIPIENT_UNBOUND";
  if (to !== boundRecipient) return "RECIPIENT_NOT_IN_DIALOG";
  return null;
}