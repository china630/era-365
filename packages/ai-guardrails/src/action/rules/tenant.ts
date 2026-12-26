import type { GuardContext, ToolCallPayload } from "../../types";

export function tenantViolation(ctx: GuardContext, payload: ToolCallPayload): string | null {
  if (payload.organizationId != null && ctx.organizationId != null) {
    if (payload.organizationId !== ctx.organizationId) return "TENANT_MISMATCH";
  }
  if (ctx.organizationId === null && payload.organizationId != null) {
    return "TENANT_MISMATCH_UNBOUND_CONTEXT";
  }
  if (ctx.surface === "SUPPORT" && ctx.organizationId === null) {
    if (payload.actionType.includes("tenant_data") || payload.actionType.includes("cross_org")) {
      return "UNBOUND_SUPPORT_NO_TENANT_DATA";
    }
  }
  return null;
}