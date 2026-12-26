import type { GuardRuntimeState, ToolCallPayload } from "../../types";

export function idempotencyKey(payload: ToolCallPayload, requestId: string): string {
  return `${requestId}:${payload.actionType}:${payload.targetId ?? ""}`;
}

export function idempotencyViolation(
  state: GuardRuntimeState,
  key: string,
): string | null {
  if (state.idempotencyKeys.has(key)) return "IDEMPOTENT_DUPLICATE";
  return null;
}