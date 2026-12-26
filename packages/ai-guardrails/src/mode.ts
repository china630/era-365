import type { GuardDecision, GuardMode, GuardVerdict } from "./types";
import { isShadow } from "./config/schema";

export function applyGuardMode(decision: GuardDecision, mode: GuardMode): GuardDecision {
  if (mode === "off") {
    return decision;
  }
  if (!isShadow(mode)) return decision;
  const shadowWould = decision.verdict;
  let verdict: GuardVerdict = decision.verdict;
  if (verdict === "BLOCK" || verdict === "ESCALATE" || verdict === "DRAFT_ONLY") {
    verdict = "ALLOW";
  }
  return { ...decision, verdict, shadowWould };
}

/** Whether enforce-mode routing should hand off to a human (false in shadow/off). */
export function enforceRoutedToHuman(
  mode: GuardMode,
  decision: GuardDecision,
  requiresHuman: boolean,
): boolean {
  if (mode !== "enforce") return false;
  const would = decision.shadowWould ?? decision.verdict;
  return would === "ESCALATE" || requiresHuman;
}