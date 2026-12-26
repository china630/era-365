import type { GuardContext, ToolCallPayload } from "../../types";

const ACTION_PERMISSIONS: Record<string, string> = {
  lead_update: "crm.leads.write",
  quote_create: "crm.quotes.write",
  message_send: "crm.messages.send",
  memory_write: "ai.memory.write",
  memory_read: "ai.memory.read",
  export_bulk: "crm.export",
};

export function rbacViolation(ctx: GuardContext, payload: ToolCallPayload): string | null {
  if (ctx.actor.kind === "CUSTOMER") return null;
  const required = ACTION_PERMISSIONS[payload.actionType];
  if (!required) return null;
  const perms = ctx.actor.permissions ?? [];
  if (!perms.includes(required)) return `RBAC_MISSING_${required}`;
  return null;
}