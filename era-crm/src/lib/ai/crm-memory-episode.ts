import { prisma } from "@/lib/prisma";
import { getCrmMemoryBridge } from "./crm-memory.bridge";

export async function writeLeadClosedEpisode(input: {
  organizationId: string;
  leadId: string;
  outcome: "WON" | "LOST";
  staffUserId: string;
}): Promise<void> {
  const lead = await prisma.lead.findFirst({
    where: { id: input.leadId, organizationId: input.organizationId },
    select: {
      id: true,
      title: true,
      stage: true,
      conversations: {
        take: 1,
        orderBy: { lastMessageAt: "desc" },
        select: { id: true, channel: true, externalChatId: true },
      },
    },
  });
  if (!lead) return;
  const conv = lead.conversations[0];
  const memory = getCrmMemoryBridge();
  const ctx = memory.buildGuardContext({
    organizationId: input.organizationId,
    conversationId: conv?.id ?? input.leadId,
    channel: conv?.channel ?? "OTHER",
    locale: "en",
    staffUserId: input.staffUserId,
    externalChatId: conv?.externalChatId,
  });
  const problem = `Lead closed: ${lead.title ?? lead.id} (${lead.stage})`;
  const actions = `Stage moved to ${input.outcome}`;
  try {
    await memory.writeEpisode(ctx, {
      sourceType: "CRM_LEAD",
      sourceId: input.leadId,
      problem,
      actions,
      outcome: input.outcome,
    });
  } catch {
    /* episodic is best-effort */
  }
}

export async function writeConversationClosedEpisode(input: {
  organizationId: string;
  conversationId: string;
  staffUserId: string;
}): Promise<void> {
  const conversation = await prisma.conversation.findFirst({
    where: { id: input.conversationId, organizationId: input.organizationId },
    include: {
      messages: { orderBy: { sentAt: "desc" }, take: 3 },
    },
  });
  if (!conversation || conversation.status !== "CLOSED") return;
  const memory = getCrmMemoryBridge();
  const ctx = memory.buildGuardContext({
    organizationId: input.organizationId,
    conversationId: conversation.id,
    channel: conversation.channel,
    locale: "en",
    staffUserId: input.staffUserId,
    externalChatId: conversation.externalChatId,
  });
  const snippet = conversation.messages
    .map((m) => m.text ?? "")
    .filter(Boolean)
    .join(" | ")
    .slice(0, 500);
  const problem = snippet || `Conversation ${conversation.id} resolved`;
  try {
    await memory.writeEpisode(ctx, {
      sourceType: "CRM_CONVERSATION",
      sourceId: conversation.id,
      problem,
      actions: "Thread closed by staff",
      outcome: "RESOLVED",
    });
  } catch {
    /* best-effort */
  }
}