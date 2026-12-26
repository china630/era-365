import type { GuardContext, GuardDecision, GuardRiskTier, AiGuardrailsConfigResolved } from "../types";
import { applyGuardMode } from "../mode";
import { applyMatrixOverrides } from "./matrix-overrides";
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
  combinedInputRisk: GuardRiskTier | null,
  config: AiGuardrailsConfigResolved,
): { decision: GuardDecision; route: ReturnType<typeof defaultMatrixRoute> } {
  const scenario = classifyScenarioFromHint(ctx.surface, scenarioHint);
  const baseRoute = applyMatrixOverrides(
    defaultMatrixRoute(ctx.surface, scenario),
    config,
    String(scenario),
  );
  let riskTier = baseRoute.riskTier;
  if (ctx.surface === "CRM") {
    riskTier = elevateRisk(riskTier, riskForCrmScenario(scenario as never));
  } else {
    riskTier = elevateRisk(riskTier, riskForSupportScenario(scenario as never));
  }
  riskTier = elevateRisk(riskTier, combinedInputRisk);

  const defaultSend =
    ctx.surface === "CRM"
      ? baseRoute.draftOnly
        ? "draft_only"
        : "auto_send"
      : "auto_send";
  const sendMode =
    config.routing.sendMode[String(scenario)] ??
    config.routing.sendMode.default ??
    defaultSend;

  let verdict: GuardDecision["verdict"] = "ALLOW";
  const reasons: string[] = [];
  if (baseRoute.requiresHuman || riskTier === "HIGH") {
    verdict = "ESCALATE";
    reasons.push("ROUTED_TO_HUMAN");
  } else if (sendMode === "draft_only" || baseRoute.draftOnly) {
    verdict = "DRAFT_ONLY";
    reasons.push("DRAFT_ONLY_MATRIX");
  }

  const decision = applyGuardMode(
    {
      verdict,
      reasons,
      riskTier,
      degraded: false,
      layer: 3,
    },
    config.mode,
  );

  return {
    route: { ...baseRoute, riskTier, draftOnly: sendMode === "draft_only" || baseRoute.draftOnly },
    decision,
  };
}