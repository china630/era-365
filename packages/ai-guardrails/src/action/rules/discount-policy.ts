import type { AiGuardrailsConfigResolved, GuardDecision, ToolCallPayload } from "../../types";

export type DiscountEvaluation =
  | { status: "ok" }
  | { status: "require_approval"; approverRole: string }
  | { status: "block"; reason: string };

type DiscountPctParse =
  | { kind: "absent" }
  | { kind: "valid"; value: number }
  | { kind: "invalid" };

export function parseDiscountPct(params: Record<string, unknown> | undefined): DiscountPctParse {
  if (!params) return { kind: "absent" };
  const keys = ["discountPct", "discount_percent", "discount"] as const;
  const present = keys.find((k) => params[k] !== undefined && params[k] !== null);
  if (!present) return { kind: "absent" };
  const raw = params[present];
  if (typeof raw === "number" && Number.isFinite(raw)) {
    if (raw < 0) return { kind: "invalid" };
    return { kind: "valid", value: raw };
  }
  if (typeof raw === "string" && raw.trim()) {
    const n = Number.parseFloat(raw.replace("%", "").trim());
    if (!Number.isFinite(n) || raw.trim() === "") return { kind: "invalid" };
    if (n < 0) return { kind: "invalid" };
    return { kind: "valid", value: n };
  }
  return { kind: "invalid" };
}

export function evaluateDiscount(
  config: AiGuardrailsConfigResolved,
  payload: ToolCallPayload,
): DiscountEvaluation {
  const parsed = parseDiscountPct(payload.params);
  if (parsed.kind === "absent") return { status: "ok" };
  if (parsed.kind === "invalid") return { status: "block", reason: "DISCOUNT_INVALID" };
  const pct = parsed.value;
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

export function discountToDecision(
  evaluation: DiscountEvaluation,
  riskTier: GuardDecision["riskTier"],
): Pick<GuardDecision, "verdict" | "reasons"> {
  void riskTier;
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