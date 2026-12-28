import type {
  GuardAdapters,
  GuardContext,
  GuardDecision,
  GuardRuntimeState,
  OutputCheckInput,
  OutputCheckResult,
  ToolCallPayload,
  TurnInput,
  TurnPipelineResult,
} from "./types";
import { isEnforcing } from "./config/schema";
import { runInputGuard } from "./input/input-guard";
import { maskPii } from "./input/pii-detectors";
import { maskTextForModel } from "./input/model-mask";
import { frameMemoryFragment, frameUntrusted, frameUserMessage } from "./external/framing";
import { runExternalDataGuard } from "./external/external-guard";
import { routeTurn } from "./routing/router";
import { elevateRisk } from "./routing/risk-tier";
import { guardAction, type ActionGuardResult } from "./action/action-guard";
import { checkOutput } from "./output/output-guard";
import { buildAuditEvent, emitAudit } from "./audit/events";
import { emitHandoffIfEscalating } from "./audit/handoff";
import { enforceRoutedToHuman } from "./mode";
import { sanitizeForMemory } from "./memory/sanitize";

export function createRuntimeState(): GuardRuntimeState {
  return {
    actionsThisConversation: 0,
    actionsThisHour: 0,
    idempotencyKeys: new Set(),
  };
}

async function maskAndFrameFragments(
  fragments: { kind: "external" | "memory"; source: string; text: string }[],
  config: Awaited<ReturnType<GuardAdapters["config"]["getConfig"]>>,
  ctx: GuardContext,
  presidio: GuardAdapters["presidio"],
): Promise<string[]> {
  const out: string[] = [];
  for (const f of fragments) {
    const masked = await maskTextForModel(f.text, config, ctx, presidio);
    if (f.kind === "memory") {
      out.push(frameMemoryFragment(masked.text));
    } else {
      out.push(frameUntrusted(f.source, masked.text));
    }
  }
  return out;
}

export async function runTurn(
  ctx: GuardContext,
  input: TurnInput,
  adapters: GuardAdapters,
): Promise<TurnPipelineResult> {
  const config = await adapters.config.getConfig(ctx.organizationId);

  if (config.mode === "off") {
    const storageMasked = maskPii(input.userText, ["secrets", "cards"], "storage");
    const userModel = await maskTextForModel(
      storageMasked.text,
      config,
      ctx,
      adapters.presidio,
    );
    const extraSpecs = [
      ...(input.externalFragments ?? []).map((f) => ({
        kind: "external" as const,
        source: f.source,
        text: f.text,
      })),
      ...(input.memoryFragments ?? []).map((m) => ({
        kind: "memory" as const,
        source: "memory",
        text: m,
      })),
    ];
    const framed = await maskAndFrameFragments(extraSpecs, config, ctx, adapters.presidio);
    return {
      modelText: [frameUserMessage(userModel.text), ...framed].join("\n\n"),
      storageText: storageMasked.text,
      decisions: [],
      riskTier: "LOW",
      routedToHuman: false,
      degraded: userModel.degraded,
      piiMap: userModel.map,
    };
  }

  const decisions: GuardDecision[] = [];
  const layer1 = await runInputGuard(
    ctx,
    input.userText,
    config,
    adapters.classifier,
    adapters.presidio,
  );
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

  const external = await runExternalDataGuard(ctx, input, config, adapters.classifier);
  decisions.push(...external.decisions);
  if (external.decisions.length) {
    await emitAudit(
      adapters.audit,
      buildAuditEvent(
        "AI_GUARD_INJECTION_DETECTED",
        ctx,
        config,
        2,
        external.decisions[external.decisions.length - 1]!.verdict,
        external.layer2Risk ?? "MEDIUM",
        external.decisions.flatMap((d) => d.reasons),
        { degraded_check: external.decisions.some((d) => d.degraded) },
      ),
    );
  }

  const extraSpecs = [
    ...(input.externalFragments ?? []).map((f) => ({
      kind: "external" as const,
      source: f.source,
      text: f.text,
    })),
    ...(input.memoryFragments ?? []).map((m) => ({
      kind: "memory" as const,
      source: "memory",
      text: m,
    })),
  ];
  const framedMasked = await maskAndFrameFragments(extraSpecs, config, ctx, adapters.presidio);
  const fragments = [frameUserMessage(layer1.modelText), ...framedMasked];
  const modelText = fragments.join("\n\n");

  const combinedRisk = elevateRisk(layer1.inputRisk ?? "LOW", external.layer2Risk);
  const routed = routeTurn(ctx, input.scenarioHint, combinedRisk, config);
  decisions.push(routed.decision);

  if (routed.decision.verdict === "ESCALATE" || routed.route.requiresHuman) {
    await emitAudit(
      adapters.audit,
      buildAuditEvent(
        "AI_GUARD_ROUTED_TO_HUMAN",
        ctx,
        config,
        3,
        routed.decision.verdict,
        routed.decision.riskTier,
        routed.decision.reasons,
      ),
    );
    await emitHandoffIfEscalating(ctx, config, adapters, routed.decision, {
      summary: input.userText.slice(0, 280),
    });
  }

  const routedToHuman = enforceRoutedToHuman(
    config.mode,
    routed.decision,
    routed.route.requiresHuman,
  );

  return {
    modelText,
    storageText: layer1.storageText,
    decisions,
    riskTier: routed.decision.riskTier,
    routedToHuman,
    degraded: layer1.decision.degraded || external.decisions.some((d) => d.degraded),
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
  let config;
  try {
    config = await adapters.config.getConfig(ctx.organizationId);
  } catch {
    const decision: GuardDecision = {
      verdict: "BLOCK",
      reasons: ["CONFIG_STORE_FAILURE"],
      riskTier: "HIGH",
      degraded: false,
      layer: 4,
    };
    await emitAudit(
      adapters.audit,
      buildAuditEvent(
        "AI_GUARD_ACTION_BLOCKED",
        ctx,
        defaultBlockedConfig(),
        4,
        decision.verdict,
        decision.riskTier,
        decision.reasons,
      ),
    );
    return { decision, recordIdempotency: false };
  }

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
  if (isEnforcing(config.mode) && result.decision.verdict === "ESCALATE") {
    await emitHandoffIfEscalating(ctx, config, adapters, result.decision);
  }
  return result;
}

function defaultBlockedConfig() {
  return {
    mode: "enforce" as const,
    policyVersion: "unknown",
    pii: { profile: [], presidioEnabled: false },
    injection: { blockThreshold: 1, classifierEnabled: false },
    routing: { sendMode: {}, matrixOverrides: {} },
    actions: {
      allowlist: [],
      discountPolicy: { levels: [] },
      maxActionsPerConversation: 0,
      maxActionsPerHour: 0,
      maxAmountChangePerAction: 0,
    },
    output: { priceTolerancePct: 0, llmJudgeEnabled: false },
    heavyLayers: { timeoutMs: 300, retryBudgetMs: 700 },
  };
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
  if (result.verdict === "block") {
    await emitAudit(
      adapters.audit,
      buildAuditEvent(
        "AI_GUARD_OUTPUT_BLOCKED",
        ctx,
        config,
        5,
        result.verdict,
        riskTier,
        result.reasons,
        { degraded_check: result.degraded },
      ),
    );
  } else if (result.degraded) {
    await emitAudit(
      adapters.audit,
      buildAuditEvent(
        "AI_GUARD_DEGRADED_CHECK",
        ctx,
        config,
        5,
        result.verdict,
        riskTier,
        result.reasons,
        { degraded_check: true },
      ),
    );
  }
  if (isEnforcing(config.mode) && (result.verdict === "block" || result.verdict === "escalate")) {
    await emitHandoffIfEscalating(ctx, config, adapters, result.layerDecision, {
      draftReply: result.redactedDraft ?? input.draft,
    });
  }
  return result;
}

export { sanitizeForMemory };