import type {
  AiGuardrailsConfigResolved,
  GuardContext,
  GuardDecision,
  GuardRiskTier,
  JudgeClient,
  OutputCheckInput,
  OutputCheckResult,
  OutputVerdict,
  PresidioClient,
} from "../types";
import { maskPii } from "../input/pii-detectors";
import { createPiiMap } from "../input/pii-redactor";
import { maskPresidioEntities } from "../input/presidio-client";
import { applyHybridFallback } from "../resilience/hybrid-fallback";
import { applyGuardMode } from "../mode";
import { callHeavyLayer } from "../resilience/heavy-layer";
import { priceOutOfTolerance } from "./facts-check";
import { detectOutputLeaks } from "./leak-check";
import { detectUnconfirmedPromises } from "./promise-check";
import { mergeJudgeVerdict, runLlmJudge } from "./llm-judge";

export async function checkOutput(
  ctx: GuardContext,
  input: OutputCheckInput,
  config: AiGuardrailsConfigResolved,
  riskTier: GuardRiskTier,
  adapters: { judge?: JudgeClient; presidio?: PresidioClient },
): Promise<OutputCheckResult> {
  const reasons: string[] = [];
  let draft = input.draft;

  const priceIssue = priceOutOfTolerance(draft, input.facts, config.output.priceTolerancePct);
  if (priceIssue) reasons.push(priceIssue);

  reasons.push(...detectOutputLeaks(draft, config.pii.profile));

  const promiseIssue = detectUnconfirmedPromises(draft, Boolean(input.facts));
  if (promiseIssue) reasons.push(promiseIssue);

  let presidioFailed = false;
  if (config.pii.presidioEnabled && adapters.presidio) {
    const presidioOutcome = await callHeavyLayer(
      () => adapters.presidio!.analyze(draft, ctx.locale),
      {
        timeoutMs: config.heavyLayers.timeoutMs,
        retryBudgetMs: config.heavyLayers.retryBudgetMs,
      },
    );
    if (presidioOutcome.ok) {
      const { maskSpan } = createPiiMap("model");
      draft = maskPresidioEntities(draft, presidioOutcome.value, (kind, slice) =>
        maskSpan("EMAIL", slice),
      );
    } else {
      presidioFailed = true;
    }
  }

  const deterministicBlocked = reasons.length > 0;

  const { result: judgeResult, heavyFailed: judgeFailed } = await runLlmJudge(
    draft,
    ctx,
    config,
    adapters.judge,
    input.facts,
  );

  const heavyFailed = presidioFailed || judgeFailed;
  const heavyLayer = presidioFailed ? "presidio" : judgeFailed ? "llm_judge" : "none";

  const hybrid = applyHybridFallback(ctx.locale, {
    riskTier,
    deterministicBlocked,
    deterministicReasons: reasons,
    heavyFailed,
    heavyLayer,
  });

  let verdict: OutputVerdict = mergeJudgeVerdict(
    deterministicBlocked,
    judgeResult?.verdict ?? null,
  );
  if (hybrid.decision.verdict === "BLOCK") verdict = "block";
  if (hybrid.escalate && verdict === "allow" && heavyFailed && riskTier !== "LOW") {
    verdict = "escalate";
  }

  let redactedDraft: string | undefined;
  if (verdict === "redact" || reasons.includes("PII_IN_OUTPUT")) {
    redactedDraft = maskPii(draft, config.pii.profile, "model").text;
    verdict = "redact";
  }

  if (config.mode === "shadow" && (verdict === "block" || verdict === "escalate")) {
    verdict = "allow";
  }

  const layerDecisionBase: GuardDecision = {
    verdict:
      verdict === "block"
        ? "BLOCK"
        : verdict === "escalate"
          ? "ESCALATE"
          : verdict === "redact"
            ? "ALLOW_WITH_CHANGES"
            : "ALLOW",
    reasons: [...reasons, ...hybrid.decision.reasons],
    riskTier,
    degraded: hybrid.decision.degraded,
    layer: 5,
  };

  const layerDecision = applyGuardMode(layerDecisionBase, config.mode);

  return {
    verdict,
    redactedDraft,
    reasons,
    degraded: hybrid.decision.degraded,
    layerDecision,
  };
}