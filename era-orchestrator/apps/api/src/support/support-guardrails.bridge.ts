import { Injectable, Logger } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { SupportChannel } from "@era365/database";
import {
  checkOutputTurn,
  createRuntimeState,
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
import { createChainedAuditLog } from "../audit/audit-chain";
import { PrismaService } from "../prisma/prisma.service";
import { SystemConfigService } from "../system-config/system-config.service";
import { normalizeLocale, type SupportLocale } from "./support.types";
import {
  defaultSupportGuardrailsPlatformConfig,
  mergeGuardrailsConfig,
  SUPPORT_AI_GUARDRAILS_PLATFORM_KEY,
  supportAiGuardrailsOrgKey,
} from "./support-guardrails.config";

export type SupportGuardInbound = {
  ctx: GuardContext;
  requestId: string;
  storageText: string;
  turn: TurnPipelineResult;
  configMode: string;
};

export type SupportGuardOutbound = {
  replyText: string;
  shadowWouldBlock: boolean;
  outputReasons: string[];
  layerSummaries: { layer: number; verdict: string; reasons: string[]; shadowWould?: string }[];
};

const RUNTIME = new Map<string, GuardRuntimeState>();

function channelToGuard(channel: SupportChannel): GuardChannel {
  if (channel === "WHATSAPP") return "WHATSAPP";
  if (channel === "TELEGRAM") return "TELEGRAM";
  return "IN_APP";
}

@Injectable()
export class SupportGuardrailsBridge {
  private readonly log = new Logger(SupportGuardrailsBridge.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly systemConfig: SystemConfigService,
  ) {}

  buildContext(input: {
    conversationId: string;
    organizationId: string | null;
    channel: SupportChannel;
    locale: string | null;
    externalThreadId: string | null;
    senderUserId: string | null;
  }): { ctx: GuardContext; requestId: string } {
    const locale = normalizeLocale(input.locale) as GuardLocale;
    const requestId = randomUUID();
    return {
      requestId,
      ctx: {
        surface: "SUPPORT",
        organizationId: input.organizationId,
        actor: {
          kind: input.senderUserId ? "STAFF" : "CUSTOMER",
          userId: input.senderUserId ?? undefined,
          permissions: input.senderUserId ? ["support.use"] : [],
        },
        channel: channelToGuard(input.channel),
        locale,
        conversationId: input.conversationId,
        requestId,
        conversationRecipientId: input.externalThreadId ?? undefined,
      },
    };
  }

  runtimeFor(conversationId: string): GuardRuntimeState {
    let state = RUNTIME.get(conversationId);
    if (!state) {
      state = createRuntimeState();
      RUNTIME.set(conversationId, state);
    }
    return state;
  }

  async resolveConfig(organizationId: string | null) {
    const platformRaw = await this.systemConfig.getJson(SUPPORT_AI_GUARDRAILS_PLATFORM_KEY);
    let config = defaultSupportGuardrailsPlatformConfig();
    config = mergeGuardrailsConfig(config, platformRaw);
    if (organizationId) {
      const orgRaw = await this.systemConfig.getJson(supportAiGuardrailsOrgKey(organizationId));
      config = mergeGuardrailsConfig(config, orgRaw);
    }
    return config;
  }

  private adapters(organizationId: string | null): GuardAdapters {
    const orgScope = organizationId;
    return {
      config: {
        getConfig: async (organizationIdFromCtx) =>
          this.resolveConfig(organizationIdFromCtx ?? orgScope),
      },
      audit: {
        emit: (event) => this.emitAudit(event),
      },
    };
  }

  async runInbound(input: {
    conversationId: string;
    organizationId: string | null;
    channel: SupportChannel;
    locale: string | null;
    externalThreadId: string | null;
    senderUserId: string | null;
    userText: string;
    scenarioHint: string;
    knowledgeSnippets: { source: string; text: string }[];
  }): Promise<SupportGuardInbound> {
    const { ctx, requestId } = this.buildContext(input);
    const adapters = this.adapters(input.organizationId);
    const config = await adapters.config.getConfig(ctx.organizationId);
    const turn = await runTurn(
      ctx,
      {
        userText: input.userText,
        scenarioHint: input.scenarioHint,
        externalFragments: input.knowledgeSnippets.map((s) => ({
          source: s.source,
          text: s.text,
        })),
      },
      adapters,
    );
    return {
      ctx,
      requestId,
      storageText: turn.storageText,
      turn,
      configMode: config.mode,
    };
  }

  async runOutbound(input: {
    inbound: SupportGuardInbound;
    scenario: string;
    draftReply: string;
    externalThreadId: string | null;
  }): Promise<SupportGuardOutbound> {
    const { ctx, turn } = input.inbound;
    const adapters = this.adapters(ctx.organizationId);
    const config = await adapters.config.getConfig(ctx.organizationId);
    const state = this.runtimeFor(ctx.conversationId);
    const layerSummaries: SupportGuardOutbound["layerSummaries"] = [];

    for (const d of turn.decisions) {
      layerSummaries.push({
        layer: d.layer,
        verdict: d.verdict,
        reasons: d.reasons,
        shadowWould: d.shadowWould,
      });
    }

    const action = await guardActionTurn(
      ctx,
      {
        actionType: "message_send",
        targetId: input.externalThreadId ?? ctx.conversationId,
        organizationId: ctx.organizationId,
        params: {
          recipientId: input.externalThreadId ?? ctx.conversationId,
          scenario: input.scenario,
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

    const shadowWouldBlock =
      config.mode === "shadow" &&
      [
        output.layerDecision.shadowWould,
        action.decision.shadowWould,
        ...turn.decisions.map((d) => d.shadowWould),
      ].some(
        (v) => v === "BLOCK" || v === "ESCALATE" || v === "DRAFT_ONLY",
      );

    let replyText = input.draftReply;
    if (config.mode === "enforce") {
      const actionBlocked =
        action.decision.verdict === "BLOCK" ||
        action.decision.verdict === "ESCALATE" ||
        action.decision.verdict === "DRAFT_ONLY";
      const outputBlocked = output.verdict === "block" || output.verdict === "escalate";
      if (actionBlocked || outputBlocked) {
        replyText = output.redactedDraft ?? "";
      } else if (output.redactedDraft) {
        replyText = output.redactedDraft;
      }
    }

    return {
      replyText,
      shadowWouldBlock,
      outputReasons: output.reasons,
      layerSummaries,
    };
  }

  /** Mask snippet for logs / audit excerpts (never raw PII). */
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
    ]);
  }

  private async emitAudit(event: GuardAuditEvent): Promise<void> {
    const excerpt =
      event.meta?.maskedExcerpt && typeof event.meta.maskedExcerpt === "string"
        ? event.meta.maskedExcerpt
        : undefined;
    const piiCounts =
      event.meta?.piiCounts && typeof event.meta.piiCounts === "object"
        ? { ...(event.meta.piiCounts as Record<string, number>) }
        : undefined;

    try {
      await createChainedAuditLog(this.prisma, {
        organizationId: event.organizationId,
        userId: null,
        entityType: "support_ai_guard",
        entityId: event.conversationId,
        action: event.type,
        newValues: {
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
          piiCounts: piiCounts ?? null,
          maskedExcerpt: excerpt ? this.maskSnippet(excerpt).slice(0, 240) : null,
        },
      });
    } catch (err) {
      this.log.warn(err instanceof Error ? err.message : "support guard audit failed");
    }
  }
}