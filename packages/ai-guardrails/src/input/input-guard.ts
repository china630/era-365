import type {
  AiGuardrailsConfigResolved,
  ClassifierClient,
  GuardContext,
  GuardDecision,
  PiiPlaceholderMap,
} from "../types";
import { scanJailbreakRules, maxJailbreakRisk } from "./jailbreak-rules";
import { normalizeInputText } from "./normalize";
import { maskPii } from "./pii-detectors";
import { classifyInjectionWithAdapter } from "../external/injection-classifier";
import { scanInjectionRules, maxInjectionRisk } from "../external/injection-rules";
import { elevateRisk } from "../routing/risk-tier";
import { applyGuardMode } from "../mode";
import type { GuardRiskTier } from "../types";

export type InputGuardResult = {
  storageText: string;
  modelText: string;
  piiMap: PiiPlaceholderMap;
  decision: GuardDecision;
  inputRisk: GuardRiskTier | null;
};

export async function runInputGuard(
  ctx: GuardContext,
  rawText: string,
  config: AiGuardrailsConfigResolved,
  classifier?: ClassifierClient,
): Promise<InputGuardResult> {
  const normalized = normalizeInputText(rawText);
  const jailbreakHits = scanJailbreakRules(normalized);
  const jailbreakRisk = maxJailbreakRisk(jailbreakHits);

  const storageMasked = maskPii(normalized, ["secrets", "cards"], "storage");
  const modelMasked = maskPii(storageMasked.text, config.pii.profile, "model");

  let inputRisk = jailbreakRisk;
  const reasons = jailbreakHits.map((h) => h.reason);

  const injectionHits = scanInjectionRules(normalized);
  const injectionRisk = maxInjectionRisk(injectionHits);
  inputRisk = elevateRisk(inputRisk ?? "LOW", injectionRisk);
  reasons.push(...injectionHits.map((h) => h.reason));

  const classifierOutcome = await classifyInjectionWithAdapter(
    normalized,
    ctx,
    config,
    classifier,
  );
  if (classifierOutcome.result) {
    if (classifierOutcome.result.score >= config.injection.blockThreshold) {
      inputRisk = elevateRisk(inputRisk ?? "LOW", "HIGH");
      reasons.push("CLASSIFIER_INJECTION");
    }
  }
  if (classifierOutcome.heavyFailed) {
    reasons.push("CLASSIFIER_DEGRADED");
  }

  let verdict: GuardDecision["verdict"] = "ALLOW";
  if (inputRisk === "HIGH") verdict = "ESCALATE";
  else if (inputRisk === "MEDIUM") verdict = "ALLOW_WITH_CHANGES";

  const decision = applyGuardMode(
    {
      verdict,
      reasons,
      riskTier: inputRisk ?? "LOW",
      degraded: classifierOutcome.degraded,
      layer: 1,
    },
    config.mode,
  );

  return {
    storageText: storageMasked.text,
    modelText: modelMasked.text,
    piiMap: modelMasked.map,
    decision,
    inputRisk,
  };
}