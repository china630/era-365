import type {
  AiGuardrailsConfigResolved,
  ClassifierClient,
  GuardContext,
  GuardDecision,
  TurnInput,
} from "../types";
import { scanInjectionRules, maxInjectionRisk } from "./injection-rules";
import { elevateRisk } from "../routing/risk-tier";
import { applyGuardMode } from "../mode";

export function runExternalDataGuard(
  ctx: GuardContext,
  input: TurnInput,
  config: AiGuardrailsConfigResolved,
  _classifier?: ClassifierClient,
): { decisions: GuardDecision[]; framedExtra: string[] } {
  const decisions: GuardDecision[] = [];
  const framedExtra: string[] = [];
  const blobs = [
    ...(input.externalFragments ?? []).map((f) => f.text),
    ...(input.memoryFragments ?? []),
  ];
  for (const text of blobs) {
    const hits = scanInjectionRules(text);
    const risk = maxInjectionRisk(hits);
    if (!risk) continue;
    const elevated = elevateRisk("LOW", risk);
    const decision = applyGuardMode(
      {
        verdict: elevated === "HIGH" ? "ESCALATE" : "ALLOW_WITH_CHANGES",
        reasons: hits.map((h) => h.reason),
        riskTier: elevated,
        degraded: false,
        layer: 2,
      },
      config.mode,
    );
    decisions.push(decision);
    if (decision.shadowWould === "ESCALATE") {
      void ctx;
    }
  }
  return { decisions, framedExtra };
}