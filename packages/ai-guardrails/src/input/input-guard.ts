import type {
  AiGuardrailsConfigResolved,
  ClassifierClient,
  GuardContext,
  GuardDecision,
  PiiPlaceholderMap,
  PresidioClient,
} from "../types";
import { scanJailbreakRules, maxJailbreakRisk } from "./jailbreak-rules";
import { normalizeInputText } from "./normalize";
import { maskPii } from "./pii-detectors";
import { maskTextForModel } from "./model-mask";
import { classifyInjectionWithAdapter } from "../external/injection-classifier";
import { scanInjectionRules, maxInjectionRisk } from "../external/injection-rules";
import { elevateRisk } from "../routing/risk-tier";
import { applyGuardMode } from "../mode";
import { isEnforcing } from "../config/schema";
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
  presidio?: PresidioClient,
): Promise<InputGuardResult> {
  const normalized = normalizeInputText(rawText);
  const jailbreakHits = scanJailbreakRules(normalized);
  const jailbreakRisk = maxJailbreakRisk(jailbreakHits);

  const storageMasked = maskPii(normalized, ["secrets", "cards"], "storage");
  const modelMasked = await maskTextForModel(storageMasked.text, config, ctx, presidio);

  let inputRisk = jailbreakRisk;
  const reasons = jailbreakHits.map((h) => h.reason);

  const injectionHits = scanInjectionRules(normalized);
  const injectionRisk = maxInjectionRisk(injectionHits);
  inputRisk = elevateRisk(inputRisk ?? "LOW", injectionRisk);
  reasons.push(...injectionHits.map((h) => h.reason));

  let degraded = modelMasked.degraded;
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
    degraded = true;
  }

  let verdict: GuardDecision["verdict"] = "ALLOW";
  if (inputRisk === "HIGH") verdict = "ESCALATE";
  else if (inputRisk === "MEDIUM") verdict = "ALLOW_WITH_CHANGES";

  const heavyInputFailed = modelMasked.degraded || classifierOutcome.heavyFailed;
  if (
    isEnforcing(config.mode) &&
    heavyInputFailed &&
    (inputRisk === "MEDIUM" || inputRisk === "HIGH")
  ) {
    verdict = "ESCALATE";
    reasons.push("HEAVY_LAYER_FAIL_CLOSED:input");
  }

  const decision = applyGuardMode(
    {
      verdict,
      reasons,
      riskTier: inputRisk ?? "LOW",
      degraded,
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