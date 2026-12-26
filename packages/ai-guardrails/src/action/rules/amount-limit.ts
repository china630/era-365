import type { AiGuardrailsConfigResolved, ToolCallPayload } from "../../types";

export function amountChangeViolation(
  config: AiGuardrailsConfigResolved,
  payload: ToolCallPayload,
): string | null {
  const limit = config.actions.maxAmountChangePerAction;
  if (limit == null || !Number.isFinite(limit)) return null;
  const raw =
    payload.params?.amountChange ??
    payload.params?.amountDelta ??
    payload.params?.deltaAmount;
  if (raw == null) return null;
  const n = typeof raw === "number" ? raw : Number.parseFloat(String(raw));
  if (!Number.isFinite(n)) return "AMOUNT_CHANGE_INVALID";
  if (Math.abs(n) > limit) return "AMOUNT_CHANGE_ABOVE_LIMIT";
  return null;
}