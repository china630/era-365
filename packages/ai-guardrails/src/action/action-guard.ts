import type {
  AiGuardrailsConfigResolved,
  GuardContext,
  GuardDecision,
  GuardRuntimeState,
  ToolCallPayload,
} from "../types";
import { isShadow } from "../config/schema";
import { amountChangeViolation } from "./rules/amount-limit";
import { discountToDecision, evaluateDiscount } from "./rules/discount-policy";
import { idempotencyKey, idempotencyViolation } from "./rules/idempotency";
import { memorySecurityViolation } from "./rules/memory-security";
import { rbacViolation } from "./rules/rbac";
import { recipientViolation } from "./rules/recipient";
import { sendModeBlocksAuto } from "./rules/send-mode";
import { tenantViolation } from "./rules/tenant";

export type ActionGuardResult = {
  decision: GuardDecision;
  recordIdempotency: boolean;
};

export function guardAction(
  ctx: GuardContext,
  payload: ToolCallPayload,
  config: AiGuardrailsConfigResolved,
  state: GuardRuntimeState,
  scenario = "default",
): ActionGuardResult {
  const reasons: string[] = [];
  let verdict: GuardDecision["verdict"] = "ALLOW";
  let riskTier: GuardDecision["riskTier"] = "MEDIUM";

  if (config.mode === "off") {
    return {
      decision: {
        verdict: "ALLOW",
        reasons: [],
        riskTier: "LOW",
        degraded: false,
        layer: 4,
      },
      recordIdempotency: false,
    };
  }

  if (config.actions.maxActionsPerConversation <= state.actionsThisConversation) {
    verdict = "BLOCK";
    reasons.push("MAX_ACTIONS_PER_CONVERSATION");
  }
  if (config.actions.maxActionsPerHour <= state.actionsThisHour) {
    verdict = "BLOCK";
    reasons.push("MAX_ACTIONS_PER_HOUR");
  }

  const tenant = tenantViolation(ctx, payload);
  if (tenant) {
    verdict = "BLOCK";
    reasons.push(tenant);
    riskTier = "HIGH";
  }

  const rbac = rbacViolation(ctx, payload);
  if (rbac && verdict === "ALLOW") {
    verdict = "BLOCK";
    reasons.push(rbac);
  }

  if (!config.actions.allowlist.includes(payload.actionType)) {
    verdict = "BLOCK";
    reasons.push("ACTION_NOT_IN_ALLOWLIST");
  }

  if (payload.actionType === "export_bulk") {
    verdict = "BLOCK";
    reasons.push("BULK_EXPORT_FORBIDDEN");
  }

  const memory = memorySecurityViolation(ctx, payload);
  if (memory) {
    verdict = "BLOCK";
    reasons.push(memory);
    riskTier = "HIGH";
  }

  const recipient = recipientViolation(ctx, payload);
  if (recipient && verdict === "ALLOW") {
    verdict = "BLOCK";
    reasons.push(recipient);
  }

  const amount = amountChangeViolation(config, payload);
  if (amount && verdict === "ALLOW") {
    verdict = "BLOCK";
    reasons.push(amount);
  }

  const sendBlock = sendModeBlocksAuto(config, ctx, scenario, payload.actionType);
  if (sendBlock && verdict === "ALLOW") {
    verdict = "DRAFT_ONLY";
    reasons.push(sendBlock);
  }

  const discountEval = evaluateDiscount(config, payload);
  const discountDecision = discountToDecision(discountEval, riskTier);
  if (discountDecision.verdict !== "ALLOW" && verdict === "ALLOW") {
    verdict = discountDecision.verdict;
    reasons.push(...discountDecision.reasons);
    if (discountEval.status === "require_approval") riskTier = "HIGH";
  }

  const idem = idempotencyViolation(state, idempotencyKey(payload, ctx.requestId));
  if (idem && verdict === "ALLOW") {
    verdict = "BLOCK";
    reasons.push(idem);
  }

  const decision: GuardDecision = {
    verdict,
    reasons,
    riskTier,
    degraded: false,
    layer: 4,
  };

  if (isShadow(config.mode)) {
    decision.shadowWould = verdict;
    if (verdict === "BLOCK" || verdict === "ESCALATE" || verdict === "DRAFT_ONLY") {
      decision.verdict = "ALLOW";
    }
  }

  return {
    decision,
    recordIdempotency: verdict === "ALLOW" || verdict === "DRAFT_ONLY",
  };
}