import { randomUUID } from "node:crypto";
import {
  checkOutputTurn,
  createRuntimeState,
  customerHoldMessage,
  evaluateDiscount,
  guardActionTurn,
  redactForModelProfile,
  runTurn,
  type GuardAdapters,
  type GuardAuditEvent,
  type GuardChannel,
  type GuardContext,
  type GuardLocale,
  type GuardRuntimeState,
  type TurnPipelineResult,
} from "@era/ai-guardrails";
import { recordAudit } from "@/lib/satellite-audit";
import { loadCrmAiOrgSettings, type CrmAiOrgSettings } from "./crm-ai-settings";
import {
  findDisallowedPaymentTerms,
  type CrmCommercialPolicy,
} from "./crm-commercial-policy";
import { resolveCrmGuardrailsConfig } from "./crm-guardrails.config";

export type CrmGuardInbound = {
  ctx: GuardContext;
  requestId: string;
  turn: TurnPipelineResult;
  configMode: string;
  commercialPolicy: CrmCommercialPolicy;
};

export type CrmGuardOutbound = {
  replyText: string;
  shadowWouldBlock: boolean;
  enforceBlocked: boolean;
  draftOnly: boolean;
  heldDraft?: string;
  outputReasons: string[];
  paymentTermsViolation?: string[];
  layerSummaries: { layer: number; verdict: string; reasons: string[]; shadowWould?: string }[];
};

type RuntimeEntry = {
  state: GuardRuntimeState;
  lastUsedMs: number;
  hourBucket: number;
};

const RUNTIME = new Map<string, RuntimeEntry>();
const RUNTIME_MAX_ENTRIES = 8_000;
const RUNTIME_IDLE_TTL_MS = 4 * 60 * 60 * 1000;

function hourBucket(nowMs = Date.now()): number {
  return Math.floor(nowMs / 3_600_000);
}

/** Map CRM JWT API grants to `@era/ai-guardrails` Layer 4 permission tokens. */
function permissionsForCrmGuardActor(
  staffPermissions: string[],
  forOutbound: boolean,
): string[] {
  const perms = new Set(staffPermissions);
  if (forOutbound) {
    perms.add("api:llm_assist.draft");
    if (perms.has("api:conversations.write")) {
      perms.add("crm.messages.send");
    }
  }
  return [...perms];
}

function evictRuntimeStale(): void {
  const now = Date.now();
  for (const [id, entry] of RUNTIME) {
    if (now - entry.lastUsedMs > RUNTIME_IDLE_TTL_MS) {
      RUNTIME.delete(id);
    }
  }
  if (RUNTIME.size <= RUNTIME_MAX_ENTRIES) return;
  const sorted = [...RUNTIME.entries()].sort((a, b) => a[1].lastUsedMs - b[1].lastUsedMs);
  const trim = sorted.length - RUNTIME_MAX_ENTRIES;
  for (let i = 0; i < trim; i += 1) {
    RUNTIME.delete(sorted[i]![0]);
  }
}

export function channelToGuard(channel: string): GuardChannel {
  const c = channel.toLowerCase();
  if (c.includes("whatsapp")) return "WHATSAPP";
  if (c.includes("telegram")) return "TELEGRAM";
  if (c.includes("instagram")) return "INSTAGRAM";
  if (c.includes("email") || c.includes("mail")) return "EMAIL";
  return "OTHER";
}

export class CrmGuardrailsBridge {
  buildContext(input: {
    organizationId: string;
    conversationId: string;
    channel: string;
    locale: GuardLocale;
    staffUserId: string;
    permissions: string[];
    roleCode?: string;
    externalChatId: string;
    forOutbound?: boolean;
  }): { ctx: GuardContext; requestId: string } {
    const requestId = randomUUID();
    return {
      requestId,
      ctx: {
        surface: "CRM",
        organizationId: input.organizationId,
        actor: {
          kind: input.forOutbound ? "AI" : "STAFF",
          userId: input.staffUserId,
          permissions: permissionsForCrmGuardActor(
            input.permissions,
            Boolean(input.forOutbound),
          ),
          roleCode: input.roleCode,
        },
        channel: channelToGuard(input.channel),
        locale: input.locale,
        conversationId: input.conversationId,
        requestId,
        conversationRecipientId: input.externalChatId,
      },
    };
  }

  runtimeFor(organizationId: string, conversationId: string): GuardRuntimeState {
    evictRuntimeStale();
    const now = Date.now();
    const bucket = hourBucket(now);
    const runtimeKey = `${organizationId}:${conversationId}`;
    let entry = RUNTIME.get(runtimeKey);
    if (!entry || entry.hourBucket !== bucket) {
      entry = { state: createRuntimeState(), lastUsedMs: now, hourBucket: bucket };
      RUNTIME.set(runtimeKey, entry);
    } else {
      entry.lastUsedMs = now;
    }
    return entry.state;
  }

  async resolveOrgSettings(organizationId: string): Promise<CrmAiOrgSettings> {
    return loadCrmAiOrgSettings(organizationId);
  }

  private adapters(org: CrmAiOrgSettings, auditUserId?: string): GuardAdapters {
    return {
      config: {
        getConfig: async () => resolveCrmGuardrailsConfig(org),
      },
      audit: {
        emit: (event) => this.emitAudit(event, auditUserId),
      },
    };
  }

  async runInbound(input: {
    organizationId: string;
    conversationId: string;
    channel: string;
    locale: GuardLocale;
    staffUserId: string;
    permissions: string[];
    roleCode?: string;
    externalChatId: string;
    userText: string;
    scenarioHint: string;
    contextSnippets: { source: string; text: string }[];
    memoryFragments?: string[];
    orgSettings?: CrmAiOrgSettings;
  }): Promise<CrmGuardInbound> {
    const org = input.orgSettings ?? (await this.resolveOrgSettings(input.organizationId));
    const { ctx, requestId } = this.buildContext(input);
    const adapters = this.adapters(org, input.staffUserId);
    const config = resolveCrmGuardrailsConfig(org);
    const turn = await runTurn(
      ctx,
      {
        userText: input.userText,
        scenarioHint: input.scenarioHint,
        externalFragments: input.contextSnippets.map((s) => ({
          source: s.source,
          text: s.text,
        })),
        memoryFragments: input.memoryFragments,
      },
      adapters,
    );
    return {
      ctx,
      requestId,
      turn,
      configMode: config.mode,
      commercialPolicy: org.commercialPolicy,
    };
  }

  async runOutbound(input: {
    inbound: CrmGuardInbound;
    scenario: string;
    draftReply: string;
    discountPct?: number;
    organizationId: string;
    channel: string;
    locale: GuardLocale;
    staffUserId: string;
    permissions: string[];
    externalChatId: string;
    orgSettings?: CrmAiOrgSettings;
  }): Promise<CrmGuardOutbound> {
    const org =
      input.orgSettings ?? (await this.resolveOrgSettings(input.organizationId));
    const config = resolveCrmGuardrailsConfig(org);
    const { turn } = input.inbound;
    const { ctx } = this.buildContext({
      organizationId: input.organizationId,
      conversationId: input.inbound.ctx.conversationId,
      channel: input.channel,
      locale: input.locale,
      staffUserId: input.staffUserId,
      permissions: input.permissions,
      externalChatId: input.externalChatId,
      forOutbound: true,
    });
    const adapters = this.adapters(org, input.staffUserId);
    const state = this.runtimeFor(ctx.organizationId ?? "", ctx.conversationId);
    const layerSummaries: CrmGuardOutbound["layerSummaries"] = [];

    for (const d of turn.decisions) {
      layerSummaries.push({
        layer: d.layer,
        verdict: d.verdict,
        reasons: d.reasons,
        shadowWould: d.shadowWould,
      });
    }

    const paymentTermsViolation = findDisallowedPaymentTerms(
      input.draftReply,
      input.inbound.commercialPolicy,
    );

    const discountEvaluation = evaluateDiscount(config, {
      actionType: "message_send",
      targetId: input.externalChatId,
      organizationId: ctx.organizationId ?? undefined,
      params: {
        recipientId: input.externalChatId,
        scenario: input.scenario,
        ...(input.discountPct != null ? { discountPct: input.discountPct } : {}),
      },
    });
    const discountPolicyBlocked =
      discountEvaluation.status === "block" || discountEvaluation.status === "require_approval";

    const action = await guardActionTurn(
      ctx,
      {
        actionType: "message_send",
        targetId: input.externalChatId,
        organizationId: ctx.organizationId,
        params: {
          recipientId: input.externalChatId,
          scenario: input.scenario,
          ...(input.discountPct != null ? { discountPct: input.discountPct } : {}),
        },
      },
      adapters,
      state,
      input.scenario,
    );
    layerSummaries.push({
      layer: action.decision.layer,
      verdict: action.decision.verdict,
      reasons: action.decision.reasons,
      shadowWould: action.decision.shadowWould,
    });

    const output = await checkOutputTurn(
      ctx,
      { draft: input.draftReply },
      turn.riskTier,
      adapters,
    );
    layerSummaries.push({
      layer: output.layerDecision.layer,
      verdict: output.layerDecision.verdict,
      reasons: output.reasons,
      shadowWould: output.layerDecision.shadowWould,
    });

    if (paymentTermsViolation.length) {
      layerSummaries.push({
        layer: 5,
        verdict: "BLOCK",
        reasons: ["PAYMENT_TERMS_NOT_ALLOWED"],
      });
    }
    if (discountPolicyBlocked) {
      layerSummaries.push({
        layer: 4,
        verdict: discountEvaluation.status === "require_approval" ? "ESCALATE" : "BLOCK",
        reasons: [
          discountEvaluation.status === "require_approval"
            ? `DISCOUNT_REQUIRES_${discountEvaluation.approverRole}`
            : discountEvaluation.reason,
        ],
      });
    }

    const shadowWouldBlock =
      config.mode === "shadow" &&
      [
        output.layerDecision.shadowWould,
        action.decision.shadowWould,
        ...turn.decisions.map((d) => d.shadowWould),
        paymentTermsViolation.length ? "BLOCK" : undefined,
      ].some((v) => v === "BLOCK" || v === "ESCALATE" || v === "DRAFT_ONLY");

    const hold = customerHoldMessage(ctx.locale);
    let replyText = input.draftReply;
    let enforceBlocked = false;
    let draftOnly = false;
    let heldDraft: string | undefined;

    const outputBlockedByTerms = paymentTermsViolation.length > 0;

    if (config.mode === "enforce") {
      const actionBlocked =
        action.decision.verdict === "BLOCK" || action.decision.verdict === "ESCALATE";
      const outputBlocked = output.verdict === "block" || output.verdict === "escalate";
      const policyBlocked =
        actionBlocked || outputBlocked || outputBlockedByTerms || discountPolicyBlocked;

      draftOnly =
        config.routing.sendMode.default === "draft_only" ||
        action.decision.verdict === "DRAFT_ONLY" ||
        action.decision.shadowWould === "DRAFT_ONLY";

      if (policyBlocked) {
        enforceBlocked = true;
        draftOnly = true;
        heldDraft = hold;
        replyText = hold;
      } else {
        const staffDraftText = output.redactedDraft?.trim()
          ? output.redactedDraft
          : input.draftReply;
        draftOnly = true;
        enforceBlocked = false;
        heldDraft = staffDraftText;
        replyText = hold;
      }
    } else if (config.routing.sendMode.default === "draft_only") {
      draftOnly = true;
      heldDraft = input.draftReply;
    }

    return {
      replyText,
      shadowWouldBlock,
      enforceBlocked,
      draftOnly,
      heldDraft,
      outputReasons: output.reasons,
      paymentTermsViolation: paymentTermsViolation.length ? paymentTermsViolation : undefined,
      layerSummaries,
    };
  }

  maskSnippet(text: string): string {
    return redactForModelProfile(text, [
      "secrets",
      "cards",
      "fin",
      "passport",
      "voen",
      "iban",
      "phone",
      "email",
      "presidio_names",
    ]);
  }

  private async emitAudit(event: GuardAuditEvent, userId?: string): Promise<void> {
    const excerpt =
      event.meta?.maskedExcerpt && typeof event.meta.maskedExcerpt === "string"
        ? event.meta.maskedExcerpt
        : undefined;
    try {
      await recordAudit(
        { userId: userId ?? null },
        "crm_ai_guard",
        event.conversationId,
        event.type,
        {
          requestId: event.requestId,
          surface: event.surface,
          channel: event.channel,
          layer: event.layer,
          verdict: event.verdict,
          riskTier: event.riskTier,
          mode: event.mode,
          policyVersion: event.policyVersion,
          reasonCodes: event.reasonCodes,
          degraded_check: event.degraded_check,
          durationMs: event.durationMs ?? null,
          maskedExcerpt: excerpt ? this.maskSnippet(excerpt).slice(0, 240) : null,
        },
      );
    } catch {
      /* audit must not break draft */
    }
  }
}

export const crmGuardrailsBridge = new CrmGuardrailsBridge();