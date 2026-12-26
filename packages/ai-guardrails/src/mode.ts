import type { GuardDecision, GuardMode, GuardVerdict } from "./types";
import { isShadow } from "./config/schema";

export function applyGuardMode(decision: GuardDecision, mode: GuardMode): GuardDecision {
  if (mode === "off") {
    return { ...decision, verdict: "ALLOW", reasons: [], shadowWould: decision.verdict };
  }
  if (!isShadow(mode)) return decision;
  const shadowWould = decision.verdict;
  let verdict: GuardVerdict = decision.verdict;
  if (verdict === "BLOCK" || verdict === "ESCALATE") {
    verdict = "ALLOW";
  }
  return { ...decision, verdict, shadowWould };
}