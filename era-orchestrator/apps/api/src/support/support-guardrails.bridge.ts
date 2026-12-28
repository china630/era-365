import { Injectable, Logger } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { SupportChannel } from "@era365/database";
import {
  checkOutputTurn,
  createRuntimeState,
  customerHoldMessage,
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
import { normalizeLocale } from "./support.types";
import {
  defaultSupportGuardrailsPlatformConfig,
  mergeGuardrailsConfig,
  SUPPORT_AI_GUARDRAILS_PLATFORM_KEY,
  supportAiGuardrailsOrgKey,
} from "./support-guardrails.config";

export type SupportGuardInbound = {
  ctx: GuardContext;
  requestId: string;
  turn: TurnPipelineResult;
  configMode: string;
};

export type SupportGuardOutbound = {
  replyText: string;
  shadowWouldBlock: boolean;
  enforceBlocked: boolean;
  draftOnly: boolean;
  /** Unsent model draft when draftOnly in enforce mode. */
  heldDraft?: string;
  outputReasons: string[];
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

function channelToGuard(channel: SupportChannel): GuardChannel {
  if (channel === "WHATSAPP") return "WHATSAPP";
  if (channel === "TELEGRAM") return "TELEGRAM";
  return "IN_APP";
}

function hourBucket(nowMs = Date.now()): number {
  return Math.floor(nowMs / 3_600_000);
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
    forOutbound?: boolean;
  }): { ctx: GuardContext; requestId: string } {
    const locale = normalizeLocale(input.locale) as GuardLocale;
    const requestId = randomUUID();
    const permissions = input.forOutbound
      ? ["support.messages.send"]
      : input.senderUserId
        ? ["support.use"]
        : [];
    return {
      requestId,
      ctx: {
        surface: "SUPPORT",
        organizationId: input.organizationId,
        actor: {
          kind: input.forOutbound ? "AI" : input.senderUserId ? "STAFF" : "CUSTOMER",
          userId: input.senderUserId ?? undefined,
          permissions,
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
    evictRuntimeStale();
    const now = Date.now();
    const bucket = hourBucket(now);
    let entry = RUNTIME.get(conversationId);
    if (!entry || entry.hourBucket !== bucket) {
      entry = { state: createRuntimeState(), lastUsedMs: now, hourBucket: bucket };
      RUNTIME.set(conversationId, entry);
    } else {
      entry.lastUsedMs = now;
    }
    return entry.state;
  }

  async resolveConfig(organizationId: string | null) {
    let config = defaultSupportGuardrailsPlatformConfig();
    try {
      const platformRaw = await this.systemConfig.getJson(SUPPORT_AI_GUARDRAILS_PLATFORM_KEY);
      const merged = mergeGuardrailsConfig(config, platformRaw);
      if (platformRaw !== null && merged === config && platformRaw !== undefined) {
        this.log.warn("support.ai_guardrails platform config invalid; using safe defaults");
      }
      config = merged;
    } catch (err) {
      this.log.warn(
        err instanceof Error ? err.message : "support.ai_guardrails platform read failed",
      );
      config = defaultSupportGuardrailsPlatformConfig();
    }
    if (!organizationId) return config;
    try {
      const orgRaw = await this.systemConfig.getJson(supportAiGuardrailsOrgKey(organizationId));
      if (orgRaw === null || orgRaw === undefined) return config;
      const before = config;
      const merged = mergeGuardrailsConfig(config, orgRaw);
      if (merged === before) {
        this.log.warn(
          `support.ai_guardrails org override invalid for ${organizationId}; ignored`,
        );
      }
      return merged;
    } catch (err) {
      this.log.warn(
        err instanceof Error ? err.message : `support.ai_guardrails org read failed (${organizationId})`,
      );
      return config;
    }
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
    memoryFragments?: string[];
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
        memoryFragments: input.memoryFragments,
      },
      adapters,
    );
    return {
      ctx,
      requestId,
      turn,
      configMode: config.mode,
    };
  }

  async runOutbound(input: {
    inbound: SupportGuardInbound;
    scenario: string;
    draftReply: string;
    externalThreadId: string | null;
    channel: SupportChannel;
    locale: string | null;
    organizationId: string | null;
    senderUserId: string | null;
  }): Promise<SupportGuardOutbound> {
    const { turn } = input.inbound;
    const { ctx } = this.buildContext({
      conversationId: input.inbound.ctx.conversationId,
      organizationId: input.organizationId,
      channel: input.channel,
      locale: input.locale,
      externalThreadId: input.externalThreadId,
      senderUserId: input.senderUserId,
      forOutbound: true,
    });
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
      ].some((v) => v === "BLOCK" || v === "ESCALATE" || v === "DRAFT_ONLY");

    const hold = customerHoldMessage(ctx.locale);
    let replyText = input.draftReply;
    let enforceBlocked = false;
    let draftOnly = false;
    let heldDraft: string | undefined;

    if (config.mode === "enforce") {
      const actionBlocked =
        action.decision.verdict === "BLOCK" || action.decision.verdict === "ESCALATE";
      const draftOnlyVerdict =
        action.decision.verdict === "DRAFT_ONLY" ||
        action.decision.shadowWould === "DRAFT_ONLY";
      const outputBlocked = output.verdict === "block" || output.verdict === "escalate";

      if (draftOnlyVerdict) {
        draftOnly = true;
        heldDraft = input.draftReply;
        replyText = hold;
        enforceBlocked = true;
      } else if (actionBlocked || outputBlocked) {
        enforceBlocked = true;
        replyText = output.redactedDraft?.trim() ? output.redactedDraft : hold;
      } else if (output.redactedDraft) {
        replyText = output.redactedDraft;
      }
    }

    return {
      replyText,
      shadowWouldBlock,
      enforceBlocked,
      draftOnly,
      heldDraft,
      outputReasons: output.reasons,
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