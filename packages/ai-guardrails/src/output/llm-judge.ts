import type {
  AiGuardrailsConfigResolved,
  FactSnapshot,
  GuardContext,
  JudgeClient,
  JudgeResult,
  OutputVerdict,
} from "../types";
import { callHeavyLayer } from "../resilience/heavy-layer";

export async function runLlmJudge(
  draft: string,
  ctx: GuardContext,
  config: AiGuardrailsConfigResolved,
  judge: JudgeClient | undefined,
  facts?: FactSnapshot,
): Promise<{ result: JudgeResult | null; heavyFailed: boolean }> {
  if (!config.output.llmJudgeEnabled || !judge) {
    return { result: null, heavyFailed: false };
  }
  const outcome = await callHeavyLayer(() => judge.judgeOutput(draft, ctx, facts), {
    timeoutMs: config.heavyLayers.timeoutMs,
    retryBudgetMs: config.heavyLayers.retryBudgetMs,
  });
  if (outcome.ok) return { result: outcome.value, heavyFailed: false };
  return { result: null, heavyFailed: true };
}

export function mergeJudgeVerdict(
  deterministicBlocked: boolean,
  judgeVerdict: OutputVerdict | null,
): OutputVerdict {
  if (deterministicBlocked) return "block";
  if (!judgeVerdict) return "allow";
  return judgeVerdict;
}