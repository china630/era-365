import type {
  AiGuardrailsConfigResolved,
  ClassifierClient,
  GuardContext,
  GuardDecision,
  GuardRiskTier,
  TurnInput,
} from "../types";
import { classifyInjectionWithAdapter } from "./injection-classifier";
import { scanInjectionRules, maxInjectionRisk } from "./injection-rules";
import { elevateRisk } from "../routing/risk-tier";
import { applyGuardMode } from "../mode";

export type ExternalGuardResult = {
  decisions: GuardDecision[];
  layer2Risk: GuardRiskTier | null;
};

export async function runExternalDataGuard(
  ctx: GuardContext,
  input: TurnInput,
  config: AiGuardrailsConfigResolved,
  classifier?: ClassifierClient,
): Promise<ExternalGuardResult> {
  const decisions: GuardDecision[] = [];
  let layer2Risk: GuardRiskTier | null = null;
  const blobs = [
    ...(input.externalFragments ?? []).map((f) => f.text),
    ...(input.memoryFragments ?? []),
  ];
  for (const text of blobs) {
    const hits = scanInjectionRules(text);
    let risk = maxInjectionRisk(hits);
    const classifierOutcome = await classifyInjectionWithAdapter(
      text,
      ctx,
      config,
      classifier,
    );
    const reasons = hits.map((h) => h.reason);
    if (classifierOutcome.result?.score != null) {
      if (classifierOutcome.result.score >= config.injection.blockThreshold) {
        risk = elevateRisk(risk ?? "LOW", "HIGH");
        reasons.push("CLASSIFIER_INJECTION_EXTERNAL");
      }
    }
    if (!risk) continue;
    layer2Risk = elevateRisk(layer2Risk ?? "LOW", risk);
    const decision = applyGuardMode(
      {
        verdict: risk === "HIGH" ? "ESCALATE" : "ALLOW_WITH_CHANGES",
        reasons,
        riskTier: risk,
        degraded: classifierOutcome.degraded,
        layer: 2,
      },
      config.mode,
    );
    decisions.push(decision);
  }
  return { decisions, layer2Risk };
}