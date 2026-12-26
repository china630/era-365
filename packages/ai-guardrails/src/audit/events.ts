import type {
  GuardAuditEvent,
  GuardAuditSink,
  GuardContext,
  GuardDecision,
  AiGuardrailsConfigResolved,
  OutputVerdict,
} from "../types";

export function buildAuditEvent(
  type: GuardAuditEvent["type"],
  ctx: GuardContext,
  config: AiGuardrailsConfigResolved,
  layer: number,
  verdict: GuardDecision["verdict"] | OutputVerdict,
  riskTier: GuardDecision["riskTier"],
  reasonCodes: string[],
  extra?: Partial<GuardAuditEvent>,
): GuardAuditEvent {
  return {
    type,
    organizationId: ctx.organizationId,
    surface: ctx.surface,
    channel: ctx.channel,
    conversationId: ctx.conversationId,
    requestId: ctx.requestId,
    layer,
    verdict,
    riskTier,
    degraded_check: extra?.degraded_check ?? false,
    reasonCodes,
    policyVersion: config.policyVersion,
    mode: config.mode,
    durationMs: extra?.durationMs,
    meta: extra?.meta,
  };
}

export async function emitAudit(
  sink: GuardAuditSink | undefined,
  event: GuardAuditEvent,
): Promise<void> {
  if (!sink) return;
  await sink.emit(event);
}

/** Strip raw PII from audit meta — counts only. */
export function summarizePiiCounts(counts: Record<string, number>): Record<string, number> {
  return { ...counts };
}