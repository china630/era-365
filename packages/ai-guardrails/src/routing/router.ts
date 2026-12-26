import type { GuardContext, GuardDecision, GuardRiskTier, AiGuardrailsConfigResolved } from "../types";
import { defaultMatrixRoute } from "./policy-matrix";
import {
  classifyScenarioFromHint,
  elevateRisk,
  riskForCrmScenario,
  riskForSupportScenario,
} from "./risk-tier";

export function routeTurn(
  ctx: GuardContext,
  scenarioHint: string | undefined,
  inputRisk: GuardRiskTier | null,
  config: AiGuardrailsConfigResolved,
): { decision: GuardDecision; route: ReturnType<typeof defaultMatrixRoute> } {
  const scenario = classifyScenarioFromHint(ctx.surface, scenarioHint);
  const baseRoute = defaultMatrixRoute(ctx.surface, scenario);
  let riskTier = baseRoute.riskTier;
  if (ctx.surface === "CRM") {
    riskTier = elevateRisk(riskTier, riskForCrmScenario(scenario as never));
  } else {
    riskTier = elevateRisk(riskTier, riskForSupportScenario(scenario as never));
  }
  riskTier = elevateRisk(riskTier, inputRisk);

  const sendMode =
    config.routing.sendMode[String(scenario)] ??
    config.routing.sendMode["default"] ??
    (baseRoute.draftOnly ? "draft_only" : "auto_send");

  let verdict: GuardDecision["verdict"] = "ALLOW";
  const reasons: string[] = [];
  if (baseRoute.requiresHuman || riskTier === "HIGH") {
    verdict = "ESCALATE";
    reasons.push("ROUTED_TO_HUMAN");
  } else if (sendMode === "draft_only" || baseRoute.draftOnly) {
    verdict = "DRAFT_ONLY";
    reasons.push("DRAFT_ONLY_MATRIX");
  }

  return {
    route: { ...baseRoute, riskTier, draftOnly: sendMode === "draft_only" || baseRoute.draftOnly },
    decision: {
      verdict,
      reasons,
      riskTier,
      degraded: false,
      layer: 3,
    },
  };
}