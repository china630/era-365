import type {
  AiGuardrailsConfigResolved,
  GuardAdapters,
  GuardContext,
  GuardDecision,
  HandoffPayload,
} from "../types";
import { isEnforcing } from "../config/schema";
import { customerHoldMessage } from "../resilience/hybrid-fallback";

export async function emitHandoffIfEscalating(
  ctx: GuardContext,
  config: AiGuardrailsConfigResolved,
  adapters: GuardAdapters,
  decision: GuardDecision,
  extras?: Partial<HandoffPayload>,
): Promise<void> {
  if (!isEnforcing(config.mode)) return;
  if (decision.verdict !== "ESCALATE" && decision.verdict !== "BLOCK") return;
  if (!adapters.handoff) return;
  const payload: HandoffPayload = {
    organizationId: ctx.organizationId,
    conversationId: ctx.conversationId,
    requestId: ctx.requestId,
    locale: ctx.locale,
    summary: extras?.summary ?? customerHoldMessage(ctx.locale),
    draftReply: extras?.draftReply,
    escalationReason: decision.reasons[0] ?? "ESCALATION",
    layer: decision.layer,
    ...extras,
  };
  await adapters.handoff.createHandoff(payload);
}