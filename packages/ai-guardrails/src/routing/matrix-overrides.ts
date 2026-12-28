import type { AiGuardrailsConfigResolved } from "../types";
import type { RoutingDecision } from "./policy-matrix";

/** Apply org overrides — only in the stricter direction (ADR §15.1.4). */
export function applyMatrixOverrides(
  base: RoutingDecision,
  config: AiGuardrailsConfigResolved,
  scenario: string,
): RoutingDecision {
  const o = config.routing.matrixOverrides[scenario];
  if (!o) return base;
  return {
    agentMayReply: o.requiresHuman === true ? false : (o.agentMayReply ?? base.agentMayReply),
    requiresHuman: base.requiresHuman || o.requiresHuman === true,
    draftOnly: base.draftOnly || o.draftOnly === true,
    riskTier: base.riskTier,
  };
}