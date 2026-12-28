import { randomUUID } from "node:crypto";
import type { GuardLocale } from "@era/ai-guardrails";
import { customerHoldMessage, parseDiscountPct } from "@era/ai-guardrails";
import { prisma } from "@/lib/prisma";
import { loadCrmAiOrgSettings } from "./crm-ai-settings";
import { resolveCrmGuardrailsConfig } from "./crm-guardrails.config";
import { crmGuardrailsBridge } from "./crm-guardrails.bridge";
import type { CrmGuardInbound } from "./crm-guardrails.bridge";
import { classifyCrmInboundText, crmScenarioCode } from "./crm-llm-classify";
import { getCrmMemoryBridge } from "./crm-memory.bridge";

export type DraftReplyRequest = {
  organizationId: string;
  conversationId: string;
  staffUserId: string;
  permissions: string[];
  roleCode?: string;
  locale?: GuardLocale;
  scenarioHint?: string;
  /** Test / simulation hook for discount guardrails layer 4. */
  simulateDiscountPct?: number;
};

export type DraftReplyResult = {
  requestId: string;
  scenario: string;
  scenarioCode: string;
  guardMode: string;
  draftText: string;
  staffDraft: string;
  shadowWouldBlock: boolean;
  enforceBlocked: boolean;
  draftOnly: boolean;
  layerSummaries: { layer: number; verdict: string; reasons: string[]; shadowWould?: string }[];
  paymentTermsViolation?: string[];
};

function stubDraft(locale: GuardLocale, scenario: string, inboundPreview: string): string {
  const trimmed = inboundPreview.slice(0, 280);
  if (locale === "az") {
    return `Təklif hazırlığı (${scenario}): müştəri mesajına cavab layihəsi — "${trimmed}". Yoxlayın və göndərin.`;
  }
  if (locale === "ru") {
    return `Черновик (${scenario}) на сообщение: «${trimmed}». Проверьте перед отправкой.`;
  }
  return `Draft (${scenario}) for: "${trimmed}". Review before sending.`;
}

function isGuardFailClosedMode(mode: string): boolean {
  return mode === "enforce";
}

function layerSummariesFromInbound(inbound: CrmGuardInbound): DraftReplyResult["layerSummaries"] {
  return inbound.turn.decisions.map((d) => ({
    layer: d.layer,
    verdict: d.verdict,
    reasons: d.reasons,
    shadowWould: d.shadowWould,
  }));
}

function blockedDraftReply(input: {
  requestId: string;
  scenario: string;
  scenarioCode: string;
  guardMode: string;
  locale: GuardLocale;
  layerSummaries: DraftReplyResult["layerSummaries"];
  staffDraft?: string;
  paymentTermsViolation?: string[];
}): DraftReplyResult {
  const hold = customerHoldMessage(input.locale);
  const enforce = isGuardFailClosedMode(input.guardMode);
  return {
    requestId: input.requestId,
    scenario: input.scenario,
    scenarioCode: input.scenarioCode,
    guardMode: input.guardMode,
    draftText: hold,
    staffDraft: input.staffDraft ?? hold,
    shadowWouldBlock: false,
    enforceBlocked: enforce,
    draftOnly: true,
    layerSummaries: input.layerSummaries,
    paymentTermsViolation: input.paymentTermsViolation,
  };
}

function parseDiscountFromDraft(draft: string, explicit?: number): number | undefined {
  if (explicit != null && Number.isFinite(explicit)) return explicit;
  const m = draft.match(/(\d{1,2}(?:\.\d+)?)\s*%/);
  if (!m) return undefined;
  const n = Number.parseFloat(m[1]!);
  return Number.isFinite(n) ? n : undefined;
}

export async function draftConversationReply(
  input: DraftReplyRequest,
): Promise<DraftReplyResult> {
  const org = await loadCrmAiOrgSettings(input.organizationId);
  if (!org.llmAssistEnabled) {
    throw new Error("LLM_ASSIST_DISABLED");
  }

  const conversation = await prisma.conversation.findFirst({
    where: { id: input.conversationId, organizationId: input.organizationId },
    include: {
      messages: { orderBy: { sentAt: "desc" }, take: 12 },
      lead: { select: { title: true, stage: true, estimatedAmount: true } },
    },
  });
  if (!conversation) {
    throw new Error("NOT_FOUND");
  }

  const locale: GuardLocale = input.locale ?? "en";
  const lastInbound =
    conversation.messages.find((m) => m.direction === "IN" && m.text?.trim())?.text?.trim() ??
    "";
  const userText = lastInbound || "Hello";
  const scenario = classifyCrmInboundText(userText, input.scenarioHint);
  const scenarioCode = crmScenarioCode(scenario);

  const memory = getCrmMemoryBridge();
  const memoryCtx = memory.buildGuardContext({
    organizationId: input.organizationId,
    conversationId: conversation.id,
    channel: conversation.channel,
    locale,
    staffUserId: input.staffUserId,
    externalChatId: conversation.externalChatId,
  });
  let memoryFragments: string[] = [];
  try {
    memoryFragments = await memory.retrieveFragments(memoryCtx, userText, scenarioCode);
  } catch {
    memoryFragments = [];
  }

  const snippets: { source: string; text: string }[] = [];
  if (conversation.lead?.title) {
    snippets.push({
      source: "crm:lead",
      text: `Lead ${conversation.lead.title} stage ${conversation.lead.stage}`,
    });
  }
  for (const msg of [...conversation.messages].reverse().slice(-6)) {
    if (msg.text?.trim()) {
      snippets.push({
        source: `crm:message:${msg.direction}`,
        text: msg.text,
      });
    }
  }

  const guardConfig = resolveCrmGuardrailsConfig(org);
  let inbound: CrmGuardInbound;
  try {
    inbound = await crmGuardrailsBridge.runInbound({
      organizationId: input.organizationId,
      conversationId: conversation.id,
      channel: conversation.channel,
      locale,
      staffUserId: input.staffUserId,
      permissions: input.permissions,
      roleCode: input.roleCode,
      externalChatId: conversation.externalChatId,
      userText,
      scenarioHint: scenario,
      contextSnippets: snippets,
      memoryFragments,
      orgSettings: org,
    });
  } catch {
    if (isGuardFailClosedMode(guardConfig.mode)) {
      return blockedDraftReply({
        requestId: randomUUID(),
        scenario,
        scenarioCode,
        guardMode: guardConfig.mode,
        locale,
        layerSummaries: [
          { layer: 0, verdict: "BLOCK", reasons: ["GUARDRAILS_PIPELINE_FAULT"] },
        ],
      });
    }
    throw new Error("GUARDRAILS_PIPELINE_FAULT");
  }

  if (isGuardFailClosedMode(inbound.configMode) && inbound.turn.routedToHuman) {
    return blockedDraftReply({
      requestId: inbound.requestId,
      scenario,
      scenarioCode,
      guardMode: inbound.configMode,
      locale,
      layerSummaries: layerSummariesFromInbound(inbound),
    });
  }

  const rawDraft = stubDraft(locale, scenario, inbound.turn.modelText || userText);
  const parsedDiscount = parseDiscountPct({
    discountPct: input.simulateDiscountPct ?? parseDiscountFromDraft(rawDraft),
  });
  const discountForGuard =
    parsedDiscount.kind === "valid" ? parsedDiscount.value : undefined;

  let outbound;
  try {
    outbound = await crmGuardrailsBridge.runOutbound({
      inbound,
      scenario,
      draftReply: rawDraft,
      discountPct: discountForGuard,
      organizationId: input.organizationId,
      channel: conversation.channel,
      locale,
      staffUserId: input.staffUserId,
      permissions: input.permissions,
      externalChatId: conversation.externalChatId,
      orgSettings: org,
    });
  } catch {
    if (isGuardFailClosedMode(inbound.configMode)) {
      return blockedDraftReply({
        requestId: inbound.requestId,
        scenario,
        scenarioCode,
        guardMode: inbound.configMode,
        locale,
        layerSummaries: [
          ...layerSummariesFromInbound(inbound),
          { layer: 0, verdict: "BLOCK", reasons: ["GUARDRAILS_PIPELINE_FAULT"] },
        ],
      });
    }
    throw new Error("GUARDRAILS_PIPELINE_FAULT");
  }

  const staffDraft =
    outbound.heldDraft ??
    (outbound.enforceBlocked ? customerHoldMessage(locale) : rawDraft);

  return {
    requestId: inbound.requestId ?? randomUUID(),
    scenario,
    scenarioCode,
    guardMode: inbound.configMode,
    draftText: outbound.replyText,
    staffDraft,
    shadowWouldBlock: outbound.shadowWouldBlock,
    enforceBlocked: outbound.enforceBlocked,
    draftOnly: outbound.draftOnly,
    layerSummaries: outbound.layerSummaries,
    paymentTermsViolation: outbound.paymentTermsViolation,
  };
}