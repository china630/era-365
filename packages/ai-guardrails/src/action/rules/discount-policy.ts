import type { AiGuardrailsConfigResolved, GuardDecision, ToolCallPayload } from "../../types";

export type DiscountEvaluation =
  | { status: "ok" }
  | { status: "require_approval"; approverRole: string }
  | { status: "block"; reason: string };

export function evaluateDiscount(
  config: AiGuardrailsConfigResolved,
  payload: ToolCallPayload,
): DiscountEvaluation {
  const pct = readDiscountPct(payload.params);
  if (pct === null) return { status: "ok" };
  const levels = config.actions.discountPolicy.levels;
  if (!levels.length) {
    return { status: "block", reason: "DISCOUNT_POLICY_UNCONFIGURED" };
  }
  const sorted = [...levels].sort((a, b) => a.maxDiscountPct - b.maxDiscountPct);
  for (const level of sorted) {
    if (pct <= level.maxDiscountPct) {
      if (level.approverRole) {
        return { status: "require_approval", approverRole: level.approverRole };
      }
      return { status: "ok" };
    }
  }
  return { status: "block", reason: "DISCOUNT_ABOVE_MAX_TIER" };
}

function readDiscountPct(params: Record<string, unknown> | undefined): number | null {
  if (!params) return null;
  const raw = params.discountPct ?? params.discount_percent ?? params.discount;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const n = Number.parseFloat(raw.replace("%", ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function discountToDecision(
  evaluation: DiscountEvaluation,
  riskTier: GuardDecision["riskTier"],
): Pick<GuardDecision, "verdict" | "reasons"> {
  if (evaluation.status === "ok") {
    return { verdict: "ALLOW", reasons: [] };
  }
  if (evaluation.status === "require_approval") {
    return {
      verdict: "ESCALATE",
      reasons: [`DISCOUNT_REQUIRES_${evaluation.approverRole}`],
    };
  }
  return { verdict: "BLOCK", reasons: [evaluation.reason] };
}