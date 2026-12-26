import type { GuardContext, ToolCallPayload } from "../../types";

const ACTION_PERMISSIONS: Record<string, string> = {
  lead_update: "crm.leads.write",
  quote_create: "crm.quotes.write",
  message_send: "crm.messages.send",
  memory_write: "ai.memory.write",
  memory_read: "ai.memory.read",
  export_bulk: "crm.export",
};

function requiredPermission(ctx: GuardContext, actionType: string): string | null {
  if (actionType === "message_send" && ctx.surface === "SUPPORT") {
    return "support.messages.send";
  }
  return ACTION_PERMISSIONS[actionType] ?? null;
}

export function rbacViolation(ctx: GuardContext, payload: ToolCallPayload): string | null {
  const required = requiredPermission(ctx, payload.actionType);
  if (!required) return null;
  const perms = ctx.actor.permissions ?? [];
  if (perms.includes(required)) return null;
  if (
    ctx.surface === "SUPPORT" &&
    payload.actionType === "message_send" &&
    perms.includes("crm.messages.send")
  ) {
    return null;
  }
  if (!perms.includes(required)) return `RBAC_MISSING_${required}`;
  return null;
}