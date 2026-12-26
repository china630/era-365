import type {
  GuardAdapters,
  GuardContext,
  GuardRuntimeState,
  OutputCheckInput,
  OutputCheckResult,
  ToolCallPayload,
  TurnInput,
  TurnPipelineResult,
} from "./types";
import { defaultGuardrailsConfig } from "./config/schema";
import { runInputGuard } from "./input/input-guard";
import { frameMemoryFragment, frameUntrusted, frameUserMessage } from "./external/framing";
import { runExternalDataGuard } from "./external/external-guard";
import { routeTurn } from "./routing/router";
import { guardAction, type ActionGuardResult } from "./action/action-guard";
import { checkOutput } from "./output/output-guard";
import { buildAuditEvent, emitAudit } from "./audit/events";
import { sanitizeForMemory } from "./memory/sanitize";

export function createRuntimeState(): GuardRuntimeState {
  return {
    actionsThisConversation: 0,
    actionsThisHour: 0,
    idempotencyKeys: new Set(),
  };
}

export async function runTurn(
  ctx: GuardContext,
  input: TurnInput,
  adapters: GuardAdapters,
): Promise<TurnPipelineResult> {
  const config = await adapters.config.getConfig(ctx.organizationId);
  if (config.mode === "off") {
    return {
      modelText: input.userText,
      storageText: input.userText,
      decisions: [],
      riskTier: "LOW",
      routedToHuman: false,
      degraded: false,
      piiMap: { resolve: () => undefined, entries: () => [] },
    };
  }

  const decisions = [];
  const layer1 = await runInputGuard(ctx, input.userText, config, adapters.classifier);
  decisions.push(layer1.decision);
  await emitAudit(
    adapters.audit,
    buildAuditEvent(
      layer1.decision.verdict === "ESCALATE" ? "AI_GUARD_INPUT_FLAGGED" : "AI_GUARD_PII_MASKED",
      ctx,
      config,
      1,
      layer1.decision.verdict,
      layer1.decision.riskTier,
      layer1.decision.reasons,
      { degraded_check: layer1.decision.degraded },
    ),
  );

  const external = runExternalDataGuard(ctx, input, config, adapters.classifier);
  decisions.push(...external.decisions);

  const fragments = [
    frameUserMessage(layer1.modelText),
    ...(input.externalFragments ?? []).map((f) => frameUntrusted(f.source, f.text)),
    ...(input.memoryFragments ?? []).map((m) => frameMemoryFragment(m)),
    ...external.framedExtra,
  ];
  const modelText = fragments.join("\n\n");

  const routed = routeTurn(ctx, input.scenarioHint, layer1.inputRisk, config);
  decisions.push(routed.decision);

  const riskTier = routed.decision.riskTier;
  const routedToHuman =
    routed.decision.verdict === "ESCALATE" || routed.route.requiresHuman;

  return {
    modelText,
    storageText: layer1.storageText,
    decisions,
    riskTier,
    routedToHuman,
    degraded: layer1.decision.degraded,
    piiMap: layer1.piiMap,
  };
}

export async function guardActionTurn(
  ctx: GuardContext,
  payload: ToolCallPayload,
  adapters: GuardAdapters,
  state: GuardRuntimeState,
  scenario = "default",
): Promise<ActionGuardResult> {
  const config = await adapters.config.getConfig(ctx.organizationId);
  const result = guardAction(ctx, payload, config, state, scenario);
  state.actionsThisConversation += 1;
  state.actionsThisHour += 1;
  if (result.recordIdempotency) {
    const key = `${ctx.requestId}:${payload.actionType}:${payload.targetId ?? ""}`;
    state.idempotencyKeys.add(key);
  }
  await emitAudit(
    adapters.audit,
    buildAuditEvent(
      result.decision.verdict === "DRAFT_ONLY"
        ? "AI_GUARD_DRAFT_ONLY"
        : result.decision.verdict === "BLOCK"
          ? "AI_GUARD_ACTION_BLOCKED"
          : result.decision.verdict === "ESCALATE"
            ? "AI_GUARD_ACTION_APPROVAL_REQUIRED"
            : "AI_GUARD_INPUT_FLAGGED",
      ctx,
      config,
      4,
      result.decision.verdict,
      result.decision.riskTier,
      result.decision.reasons,
    ),
  );
  return result;
}

export async function checkOutputTurn(
  ctx: GuardContext,
  input: OutputCheckInput,
  riskTier: TurnPipelineResult["riskTier"],
  adapters: GuardAdapters,
): Promise<OutputCheckResult> {
  const config = await adapters.config.getConfig(ctx.organizationId);
  const facts = input.facts ?? (adapters.facts ? await adapters.facts.loadFacts(ctx) : undefined);
  const result = await checkOutput(
    ctx,
    { ...input, facts: facts ?? undefined },
    config,
    riskTier,
    { judge: adapters.judge, presidio: adapters.presidio },
  );
  await emitAudit(
    adapters.audit,
    buildAuditEvent(
      result.verdict === "block" ? "AI_GUARD_OUTPUT_BLOCKED" : "AI_GUARD_DEGRADED_CHECK",
      ctx,
      config,
      5,
      result.verdict,
      riskTier,
      result.reasons,
      { degraded_check: result.degraded },
    ),
  );
  return result;
}

export { sanitizeForMemory };