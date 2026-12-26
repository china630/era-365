import type { GuardContext, ToolCallPayload } from "../../types";

export function tenantViolation(ctx: GuardContext, payload: ToolCallPayload): string | null {
  if (payload.organizationId != null && ctx.organizationId != null) {
    if (payload.organizationId !== ctx.organizationId) return "TENANT_MISMATCH";
  }
  if (ctx.surface === "SUPPORT" && ctx.organizationId === null) {
    if (payload.actionType.includes("tenant_data") || payload.actionType.includes("cross_org")) {
      return "UNBOUND_SUPPORT_NO_TENANT_DATA";
    }
  }
  return null;
}