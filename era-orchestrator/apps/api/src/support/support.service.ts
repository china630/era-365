import { ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
  NotificationChannel,
  NotificationMessageClass,
  NotificationOutboxStatus,
  Prisma,
  type SupportCategory,
  type SupportChannel,
  type SupportConversationStatus,
  type SupportItemStatus,
  type SupportSeverity,
} from "@era365/database";
import { createChainedAuditLog } from "../audit/audit-chain";
import type { EraJwtPayload } from "../auth/jwt-payload.type";
import { PrismaService } from "../prisma/prisma.service";
import { SupportGeminiClient } from "./support-gemini.client";
import { SupportKnowledgeIndex } from "./support-knowledge";
import { SupportOutbound } from "./support-outbound";
import { SupportSecretReader } from "./support-secrets";
import {
  buildChatModelPrompt,
  buildChatUserPrompt,
  chatSystemPrompt,
  classifyHeuristic,
  fallbackReply,
  impactScore,
  itemTitle,
  parseChatDecision,
  pickDuplicate,
  supportFingerprint,
  type ChatDecision,
} from "./support-classify";
import {
  SupportGuardrailsBridge,
  type SupportGuardInbound,
  type SupportGuardOutbound,
} from "./support-guardrails.bridge";
import { SupportMemoryBridge, supportScenarioCode } from "./support-memory.bridge";
import { bakuHourWindow, buildHourlyUserPrompt, composeHourlyReport, hourlySystemPrompt } from "./support-hourly";
import { redactForModel, redactSecretsAndCards } from "./support-redact";
import {
  GEMINI_SECRET_NAME,
  OPEN_ITEM_STATUSES,
  SUPPORT_CATEGORIES,
  SUPPORT_CHANNELS,
  SUPPORT_CONVERSATION_STATUSES,
  SUPPORT_ITEM_STATUSES,
  SUPPORT_ITEM_TYPES,
  TELEGRAM_WEBHOOK_SECRET,
  WHATSAPP_APP_SECRET,
  WHATSAPP_VERIFY_TOKEN,
  normalizeLocale,
  conversationVisibleTo,
  safePagePath,
  safeSatellite,
  type SupportItemType,
  type SupportLocale,
} from "./support.types";
import { normalizeTelegram, normalizeWhatsApp, telegramTokenOk, whatsAppSignatureOk } from "./support-webhook";

const CRITICAL_TEMPLATE = "support.critical_incident";

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  if (!value) return undefined;
  return (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

@Injectable()
export class SupportService {
  private readonly log = new Logger(SupportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gemini: SupportGeminiClient,
    private readonly knowledge: SupportKnowledgeIndex,
    private readonly secrets: SupportSecretReader,
    private readonly outbound: SupportOutbound,
    private readonly guardrails: SupportGuardrailsBridge,
    private readonly memory: SupportMemoryBridge,
  ) {}

  async createConversation(user: EraJwtPayload, input: { satellite?: string; pagePath?: string; locale?: string }) {
    return this.prisma.supportConversation.create({
      data: {
        channel: "IN_APP",
        organizationId: user.organizationId,
        userId: user.sub,
        satellite: safeSatellite(input.satellite),
        pagePath: safePagePath(input.pagePath),
        locale: normalizeLocale(input.locale),
        status: "OPEN",
        category: "QUESTION",
      },
    });
  }

  async listMine(user: EraJwtPayload) {
    return this.prisma.supportConversation.findMany({
      where: this.mineWhere(user),
      orderBy: { updatedAt: "desc" },
      take: 50,
      include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
  }

  async getMine(user: EraJwtPayload, id: string) {
    const row = await this.prisma.supportConversation.findUnique({
      where: { id },
      include: { messages: { orderBy: { createdAt: "asc" }, take: 200 } },
    });
    if (!row || !this.owns(user, row)) throw new NotFoundException();
    return row;
  }

  async postMessage(user: EraJwtPayload, id: string, body: string) {
    const conversation = await this.prisma.supportConversation.findUnique({ where: { id } });
    if (!conversation || !this.owns(user, conversation)) throw new NotFoundException();
    return this.acceptUserText(conversation, redactSecretsAndCards(body), user.sub);
  }

  async listAdminConversations(query: { channel?: string; status?: string; category?: string }) {
    return this.prisma.supportConversation.findMany({
      where: {
        channel: oneOf(query.channel, SUPPORT_CHANNELS),
        status: oneOf(query.status, SUPPORT_CONVERSATION_STATUSES),
        category: oneOf(query.category, SUPPORT_CATEGORIES),
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
  }

  async getAdminConversation(id: string) {
    const row = await this.prisma.supportConversation.findUnique({
      where: { id },
      include: { messages: { orderBy: { createdAt: "asc" }, take: 200 } },
    });
    if (!row) throw new NotFoundException();
    return row;
  }

  async patchConversation(
    actor: EraJwtPayload,
    id: string,
    patch: { status?: string; category?: string },
  ) {
    const existing = await this.getAdminConversation(id);
    const status = oneOf(patch.status, SUPPORT_CONVERSATION_STATUSES);
    const category = oneOf(patch.category, SUPPORT_CATEGORIES);
    const updated = await this.prisma.supportConversation.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(category ? { category } : {}),
      },
    });
    await this.audit(actor, "SUPPORT_CONVERSATION_UPDATE", existing.organizationId, id, {
      status: existing.status,
      category: existing.category,
    }, {
      status: updated.status,
      category: updated.category,
    });
    return updated;
  }

  async adminReply(actor: EraJwtPayload, id: string, body: string) {
    const conversation = await this.getAdminConversation(id);
    const stored = redactSecretsAndCards(body);
    const message = await this.prisma.supportMessage.create({
      data: {
        conversationId: id,
        senderType: "AGENT",
        senderUserId: actor.sub,
        body: stored,
        metadata: {},
      },
    });
    const credential = await this.channelCredential(conversation.channel);
    const live = await this.secrets.channelsLive();
    const delivery = await this.outbound.deliver({
      channel: conversation.channel,
      externalThreadId: conversation.externalThreadId,
      body: stored,
      credential,
      live,
    });
    await this.prisma.supportConversation.update({
      where: { id },
      data: { status: "WAITING" },
    });
    await this.audit(actor, "SUPPORT_AGENT_REPLY", conversation.organizationId, id, null, {
      messageId: message.id,
      mode: delivery.mode,
    });
    return { message, delivery };
  }

  async listItems(query: { type?: string; status?: string; satellite?: string }) {
    return this.prisma.supportItem.findMany({
      where: {
        type: oneOf(query.type, SUPPORT_ITEM_TYPES),
        status: oneOf(query.status, SUPPORT_ITEM_STATUSES),
        satellite: safeSatellite(query.satellite) ?? undefined,
      },
      orderBy: [{ impactScore: "desc" }, { lastSeenAt: "desc" }],
      take: 100,
    });
  }

  async patchItem(actor: EraJwtPayload, id: string, patch: { status?: string; severity?: string }) {
    const existing = await this.prisma.supportItem.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException();
    const status = oneOf(patch.status, SUPPORT_ITEM_STATUSES);
    const severity = oneOf(patch.severity, ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const);
    const updated = await this.prisma.supportItem.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(severity ? { severity } : {}),
        impactScore: impactScore(severity ?? existing.severity, existing.reportCount, existing.orgCount),
      },
    });
    await this.audit(actor, "SUPPORT_ITEM_UPDATE", null, id, {
      status: existing.status,
      severity: existing.severity,
    }, {
      status: updated.status,
      severity: updated.severity,
    });
    if (
      status &&
      (status === "DONE" || status === "REJECTED") &&
      existing.status !== status
    ) {
      const link = await this.prisma.supportItemLink.findFirst({
        where: { itemId: id },
        orderBy: { createdAt: "desc" },
        include: { conversation: true },
      });
      const orgId = link?.conversation.organizationId ?? null;
      if (orgId) {
        const { ctx } = this.guardrails.buildContext({
          conversationId: link?.conversationId ?? id,
          organizationId: orgId,
          channel: link?.conversation.channel ?? "IN_APP",
          locale: link?.conversation.locale ?? null,
          externalThreadId: link?.conversation.externalThreadId ?? null,
          senderUserId: actor.sub,
        });
        await this.memory.writeClosedSupportItem({
          ctx,
          itemId: id,
          title: existing.title,
          description: existing.description,
          outcome: status === "REJECTED" ? "REJECTED" : "RESOLVED",
        });
      }
    }
    return updated;
  }

  listReports() {
    return this.prisma.supportHourlyReport.findMany({
      orderBy: { periodStart: "desc" },
      take: 48,
    });
  }

  async generateHourlyReport(at = new Date()) {
    const { periodStart, periodEnd } = bakuHourWindow(at);
    const [createdItems, criticalConversations, touched] = await Promise.all([
      this.prisma.supportItem.findMany({
        where: { firstSeenAt: { gte: periodStart, lt: periodEnd } },
        select: { type: true, title: true },
      }),
      this.prisma.supportConversation.count({
        where: { category: "CRITICAL_INCIDENT", updatedAt: { gte: periodStart, lt: periodEnd } },
      }),
      this.prisma.supportItem.findMany({
        where: { lastSeenAt: { gte: periodStart, lt: periodEnd } },
        select: { id: true, severity: true, reportCount: true, orgCount: true },
      }),
    ]);
    for (const item of touched) {
      await this.prisma.supportItem.update({
        where: { id: item.id },
        data: { impactScore: impactScore(item.severity, item.reportCount, item.orgCount) },
      });
    }
    const counts = {
      periodStart,
      periodEnd,
      newBugsCount: createdItems.filter((item) => item.type === "BUG").length,
      newFeaturesCount: createdItems.filter((item) => item.type === "FEATURE").length,
      criticalCount: criticalConversations,
      titles: createdItems.map((item) => redactForModel(item.title)).slice(0, 20),
    };
    const model = await this.secrets.modelName("synthesis");
    const apiKey = await this.secrets.read(GEMINI_SECRET_NAME, false);
    const fallback = composeHourlyReport(counts, null);
    const generated = await this.gemini.complete({
      apiKey,
      model,
      system: hourlySystemPrompt(),
      user: buildHourlyUserPrompt(counts, "en"),
      fallback: fallback.summaryMarkdown,
      json: true,
    });
    const composed = generated.source === "gemini"
      ? composeHourlyReport(counts, generated.text)
      : fallback;
    return this.prisma.supportHourlyReport.upsert({
      where: { periodStart },
      create: {
        periodStart,
        periodEnd,
        summaryMarkdown: composed.summaryMarkdown,
        recommendationsJson: composed.recommendations as unknown as Prisma.InputJsonValue,
        newBugsCount: counts.newBugsCount,
        newFeaturesCount: counts.newFeaturesCount,
        criticalCount: counts.criticalCount,
      },
      update: {
        periodEnd,
        summaryMarkdown: composed.summaryMarkdown,
        recommendationsJson: composed.recommendations as unknown as Prisma.InputJsonValue,
        newBugsCount: counts.newBugsCount,
        newFeaturesCount: counts.newFeaturesCount,
        criticalCount: counts.criticalCount,
      },
    });
  }

  async ingestWhatsApp(rawBody: Buffer, signature: string | undefined, body: unknown) {
    const secret = await this.secrets.read(WHATSAPP_APP_SECRET, true);
    if (!secret) return { ok: true, status: "unconfigured" as const };
    if (!whatsAppSignatureOk(rawBody, signature, secret)) {
      throw new ForbiddenException({ message: "Invalid signature", code: "SUPPORT_SIGNATURE" });
    }
    const inbound = normalizeWhatsApp(body);
    if (!inbound) return { ok: true, status: "ignored" as const };
    return this.ingestExternal(inbound);
  }

  async ingestTelegram(headerToken: string | undefined, body: unknown) {
    const secret = await this.secrets.read(TELEGRAM_WEBHOOK_SECRET, true);
    if (!secret) return { ok: true, status: "unconfigured" as const };
    if (!telegramTokenOk(headerToken, secret)) {
      throw new ForbiddenException({ message: "Invalid signature", code: "SUPPORT_SIGNATURE" });
    }
    const inbound = normalizeTelegram(body);
    if (!inbound) return { ok: true, status: "ignored" as const };
    return this.ingestExternal(inbound);
  }

  async verifyWhatsApp(mode: string | undefined, token: string | undefined, challenge: string | undefined) {
    const expected = await this.secrets.read(WHATSAPP_VERIFY_TOKEN, true);
    if (!expected) return { status: "unconfigured" as const };
    if (mode === "subscribe" && token && challenge && telegramTokenOk(token, expected)) {
      return { status: "verified" as const, challenge };
    }
    throw new ForbiddenException({ message: "Invalid signature", code: "SUPPORT_SIGNATURE" });
  }

  private async ingestExternal(inbound: { channel: SupportChannel; externalThreadId: string; body: string; metadata: Record<string, string> }) {
    let conversation = await this.prisma.supportConversation.findFirst({
      where: { channel: inbound.channel, externalThreadId: inbound.externalThreadId },
    });
    if (!conversation) {
      try {
        conversation = await this.prisma.supportConversation.create({
          data: {
            channel: inbound.channel,
            externalThreadId: inbound.externalThreadId,
            organizationId: null,
            userId: null,
            locale: "az",
            status: "OPEN",
            category: "QUESTION",
          },
        });
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") throw err;
        conversation = await this.prisma.supportConversation.findFirst({
          where: { channel: inbound.channel, externalThreadId: inbound.externalThreadId },
        });
        if (!conversation) throw err;
      }
    }
    const result = await this.acceptUserText(conversation, redactSecretsAndCards(inbound.body), null, inbound.metadata);
    return { ok: true, status: "accepted" as const, conversationId: result.conversation.id };
  }

  private async acceptUserText(
    conversation: {
      id: string;
      organizationId: string | null;
      locale: string | null;
      satellite: string | null;
      pagePath: string | null;
      channel: SupportChannel;
      externalThreadId: string | null;
    },
    storedBody: string,
    senderUserId: string | null,
    metadata: Record<string, string> = {},
  ) {
    const locale = normalizeLocale(conversation.locale);
    const heuristic = classifyHeuristic(storedBody);
    const snippets = this.knowledge.retrieve(storedBody);
    let inbound: SupportGuardInbound | null = null;
    const { ctx: guardCtx } = this.guardrails.buildContext({
      conversationId: conversation.id,
      organizationId: conversation.organizationId,
      channel: conversation.channel,
      locale: conversation.locale,
      externalThreadId: conversation.externalThreadId,
      senderUserId,
    });
    let memoryFragments: string[] = [];
    try {
      memoryFragments = await this.memory.retrieveFragments(
        guardCtx,
        storedBody,
        supportScenarioCode(heuristic.category),
      );
    } catch (err) {
      this.log.warn(err instanceof Error ? err.message : "support memory retrieve failed");
    }
    try {
      inbound = await this.guardrails.runInbound({
        conversationId: conversation.id,
        organizationId: conversation.organizationId,
        channel: conversation.channel,
        locale: conversation.locale,
        externalThreadId: conversation.externalThreadId,
        senderUserId,
        userText: storedBody,
        scenarioHint: heuristic.category,
        knowledgeSnippets: snippets.map((text, index) => ({
          source: `knowledge:${index + 1}`,
          text,
        })),
        memoryFragments,
      });
    } catch (err) {
      const mode = await this.guardrails.resolveConfig(conversation.organizationId).then((c) => c.mode).catch(() => "shadow" as const);
      this.log.warn(err instanceof Error ? err.message : "support guardrails inbound failed");
      if (mode !== "shadow" && mode !== "off") throw err;
    }
    const userMessage = await this.prisma.supportMessage.create({
      data: {
        conversationId: conversation.id,
        senderType: "USER",
        senderUserId,
        body: storedBody,
        metadata,
      },
    });
    const decision = await this.decide({
      conversation,
      inbound,
      locale,
      heuristic,
      storedBody,
      snippets,
    });
    let outboundGuard: SupportGuardOutbound | null = null;
    if (inbound) {
      try {
        outboundGuard = await this.guardrails.runOutbound({
          inbound,
          scenario: decision.category,
          draftReply: decision.reply,
          externalThreadId: conversation.externalThreadId,
          channel: conversation.channel,
          locale: conversation.locale,
          organizationId: conversation.organizationId,
          senderUserId,
        });
      } catch (err) {
        this.log.warn(err instanceof Error ? err.message : "support guardrails outbound failed");
        if (inbound.configMode !== "shadow" && inbound.configMode !== "off") throw err;
      }
    }
    const guardMode = inbound?.configMode ?? "off";
    let aiBody = decision.reply;
    const guardMeta: Record<string, unknown> = {
      mode: guardMode,
      requestId: inbound?.requestId ?? null,
      riskTier: inbound?.turn.riskTier ?? null,
      shadowWouldBlock: outboundGuard?.shadowWouldBlock ?? false,
      layers: outboundGuard?.layerSummaries ?? [],
      skipped: inbound ? false : true,
    };
    if (guardMode === "enforce" && outboundGuard) {
      if (outboundGuard.draftOnly) {
        guardMeta.draftOnly = true;
        guardMeta.heldDraft = outboundGuard.heldDraft;
        aiBody = outboundGuard.replyText;
      } else if (outboundGuard.enforceBlocked) {
        aiBody = outboundGuard.replyText;
        guardMeta.enforceBlocked = true;
      } else {
        aiBody = outboundGuard.replyText.trim().length > 0 ? outboundGuard.replyText : decision.reply;
      }
    } else if (outboundGuard?.replyText.trim()) {
      aiBody = outboundGuard.replyText;
    }
    const aiMessage = await this.prisma.supportMessage.create({
      data: {
        conversationId: conversation.id,
        senderType: "AI",
        body: aiBody,
        metadata: {
          source: decision.source,
          category: decision.category,
          guardrails: guardMeta,
        } as Prisma.InputJsonValue,
      },
    });
    const updated = await this.prisma.supportConversation.update({
      where: { id: conversation.id },
      data: {
        category: decision.category,
        status: decision.category === "CRITICAL_INCIDENT" ? "WAITING" : "OPEN",
        locale,
      },
    });
    const item = decision.itemType
      ? await this.linkItem(updated, userMessage.id, decision, storedBody)
      : null;
    const criticalNotified = decision.category === "CRITICAL_INCIDENT"
      ? await this.notifyCritical(updated, userMessage.id, storedBody)
      : false;
    return { conversation: updated, userMessage, aiMessage, item, criticalNotified };
  }

  private async decide(input: {
    conversation: {
      satellite: string | null;
      pagePath: string | null;
    };
    inbound: SupportGuardInbound | null;
    locale: SupportLocale;
    heuristic: ReturnType<typeof classifyHeuristic>;
    storedBody: string;
    snippets: string[];
  }): Promise<ChatDecision> {
    const storedBody = input.storedBody;
    const { locale, heuristic, snippets } = input;
    const { satellite, pagePath } = input.conversation;
    const fallback = fallbackReply(locale);
    if (input.inbound?.turn.routedToHuman && input.inbound.configMode === "enforce") {
      return { ...heuristic, reply: fallback, title: itemTitle(storedBody), source: "heuristic" };
    }
    const userPrompt = input.inbound
      ? buildChatModelPrompt({
          modelText: input.inbound.turn.modelText,
          locale,
          satellite,
          pagePath,
        })
      : buildChatUserPrompt({
          userText: storedBody,
          snippets,
          locale,
          satellite,
          pagePath,
        });
    try {
      const apiKey = await this.secrets.read(GEMINI_SECRET_NAME, false);
      const model = await this.secrets.modelName("chat");
      const generated = await this.gemini.complete({
        apiKey,
        model,
        system: chatSystemPrompt(locale),
        user: userPrompt,
        fallback,
        json: true,
      });
      if (generated.source === "fallback") {
        return { ...heuristic, reply: fallback, title: itemTitle(storedBody), source: "heuristic" };
      }
      return parseChatDecision(generated.text, storedBody, locale);
    } catch (err) {
      this.log.warn(err instanceof Error ? err.message : "support classify failed");
      return { ...heuristic, reply: fallback, title: itemTitle(storedBody), source: "heuristic" };
    }
  }

  private async linkItem(
    conversation: { id: string; organizationId: string | null; satellite: string | null; pagePath: string | null },
    messageId: string,
    decision: ChatDecision,
    storedBody: string,
  ) {
    const type = decision.itemType as SupportItemType;
    const fingerprint = supportFingerprint(type, conversation.satellite, storedBody);
    const existing = await this.prisma.supportItem.findMany({
      where: {
        type,
        satellite: conversation.satellite,
        status: { in: [...OPEN_ITEM_STATUSES] },
      },
      take: 100,
      orderBy: { lastSeenAt: "desc" },
    });
    const picked = pickDuplicate(storedBody, type, conversation.satellite, existing);
    const match = picked ? existing.find((item) => item.id === picked.id) ?? null : null;
    const now = new Date();
    if (!match) {
      const orgCount = conversation.organizationId ? 1 : 0;
      return this.prisma.supportItem.create({
        data: {
          type,
          title: decision.title.slice(0, 256),
          description: storedBody.slice(0, 4000),
          satellite: conversation.satellite,
          screenPath: conversation.pagePath,
          status: "NEW",
          severity: decision.severity,
          impactScore: impactScore(decision.severity, 1, orgCount),
          reportCount: 1,
          orgCount,
          fingerprint,
          firstSeenAt: now,
          lastSeenAt: now,
          links: { create: { conversationId: conversation.id, messageId } },
        },
      });
    }
    const already = await this.prisma.supportItemLink.findUnique({
      where: { itemId_conversationId: { itemId: match.id, conversationId: conversation.id } },
    });
    if (already) {
      return this.prisma.supportItem.update({
        where: { id: match.id },
        data: { lastSeenAt: now },
      });
    }
    const orgIds = new Set<string>();
    if (conversation.organizationId) orgIds.add(conversation.organizationId);
    const links = await this.prisma.supportItemLink.findMany({
      where: { itemId: match.id },
      select: { conversation: { select: { organizationId: true } } },
    });
    for (const link of links) {
      if (link.conversation.organizationId) orgIds.add(link.conversation.organizationId);
    }
    const reportCount = match.reportCount + 1;
    const orgCount = orgIds.size;
    return this.prisma.supportItem.update({
      where: { id: match.id },
      data: {
        reportCount,
        orgCount,
        lastSeenAt: now,
        impactScore: impactScore(match.severity, reportCount, orgCount),
        links: { create: { conversationId: conversation.id, messageId } },
      },
    });
  }

  private async notifyCritical(
    conversation: { id: string; organizationId: string | null },
    messageId: string,
    storedBody: string,
  ): Promise<boolean> {
    await this.audit(null, "SUPPORT_CRITICAL_INCIDENT", conversation.organizationId, conversation.id, null, {
      messageId,
      excerpt: redactForModel(storedBody).slice(0, 240),
    });
    if (!conversation.organizationId) return false;
    try {
      await this.prisma.notificationOutbox.create({
        data: {
          organizationId: conversation.organizationId,
          templateKey: CRITICAL_TEMPLATE,
          messageClass: NotificationMessageClass.TRANSACTIONAL,
          channel: NotificationChannel.IN_APP,
          recipient: "platform-support",
          payload: {
            conversationId: conversation.id,
            messageId,
            excerpt: redactForModel(storedBody).slice(0, 240),
          },
          status: NotificationOutboxStatus.PENDING,
          sourceEntityType: "support_conversation",
          sourceEntityId: conversation.id,
        },
      });
      return true;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return false;
      throw err;
    }
  }

  private async channelCredential(channel: SupportChannel): Promise<string> {
    if (channel === "WHATSAPP") return this.secrets.read(WHATSAPP_APP_SECRET, true);
    if (channel === "TELEGRAM") return this.secrets.read(TELEGRAM_WEBHOOK_SECRET, true);
    return "";
  }

  private mineWhere(user: EraJwtPayload): Prisma.SupportConversationWhereInput {
    return {
      userId: user.sub,
      organizationId: user.organizationId,
    };
  }

  private owns(user: EraJwtPayload, row: { userId: string | null; organizationId: string | null }): boolean {
    return conversationVisibleTo(user, row);
  }

  private audit(
    actor: EraJwtPayload | null,
    action: string,
    organizationId: string | null,
    entityId: string,
    oldValues: unknown,
    newValues: unknown,
  ) {
    return createChainedAuditLog(this.prisma, {
      organizationId,
      userId: actor?.sub ?? null,
      entityType: "support",
      entityId,
      action,
      oldValues,
      newValues,
    });
  }
}

export type { SupportCategory, SupportConversationStatus, SupportItemStatus, SupportSeverity };
