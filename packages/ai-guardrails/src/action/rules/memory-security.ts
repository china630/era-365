import type { GuardContext, ToolCallPayload } from "../../types";

/** Memory read/write must always filter by organization (ADR §14). */
export function memorySecurityViolation(
  ctx: GuardContext,
  payload: ToolCallPayload,
): string | null {
  if (!payload.actionType.startsWith("memory_")) return null;
  if (payload.actionType === "memory_read" || payload.actionType === "memory_write") {
    if (!ctx.organizationId) return "MEMORY_ORG_REQUIRED";
    const targetOrg = payload.params?.organizationId;
    if (typeof targetOrg === "string" && targetOrg !== ctx.organizationId) {
      return "MEMORY_ORG_MISMATCH";
    }
    if (payload.actionType === "memory_read") {
      const skipOrgFilter = payload.params?.skipOrganizationFilter;
      if (skipOrgFilter === true) return "MEMORY_SEARCH_WITHOUT_ORG_FILTER";
    }
  }
  return null;
}