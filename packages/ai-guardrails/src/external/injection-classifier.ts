import type {
  AiGuardrailsConfigResolved,
  ClassifierClient,
  ClassifierResult,
  GuardContext,
} from "../types";
import { callHeavyLayer } from "../resilience/heavy-layer";

export async function classifyInjectionWithAdapter(
  text: string,
  ctx: GuardContext,
  config: AiGuardrailsConfigResolved,
  classifier: ClassifierClient | undefined,
): Promise<{ result: ClassifierResult | null; heavyFailed: boolean; degraded: boolean }> {
  if (!config.injection.classifierEnabled || !classifier) {
    return { result: null, heavyFailed: false, degraded: false };
  }
  const outcome = await callHeavyLayer(
    () => classifier.classifyInjection(text, ctx),
    {
      timeoutMs: config.heavyLayers.timeoutMs,
      retryBudgetMs: config.heavyLayers.retryBudgetMs,
    },
  );
  if (outcome.ok) {
    return { result: outcome.value, heavyFailed: false, degraded: false };
  }
  return { result: null, heavyFailed: true, degraded: true };
}