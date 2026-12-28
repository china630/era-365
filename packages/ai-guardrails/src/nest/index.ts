import type {
  AiGuardrailsConfigResolved,
  GuardContext,
  GuardRuntimeState,
  ToolCallPayload,
} from "../types";
import { guardAction } from "../action/action-guard";

/**
 * Nest interceptor hook point for Layer 4 (ADR §6.3).
 * Wire in consumer apps in PR #3 / #6 — this export is the pure guard call only.
 */
export function interceptToolCall(
  ctx: GuardContext,
  payload: ToolCallPayload,
  config: AiGuardrailsConfigResolved,
  state: GuardRuntimeState,
  scenario?: string,
) {
  return guardAction(ctx, payload, config, state, scenario ?? "default");
}