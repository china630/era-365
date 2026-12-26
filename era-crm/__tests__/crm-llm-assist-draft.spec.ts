jest.mock("@/lib/satellite-audit", () => ({
  recordAudit: jest.fn().mockResolvedValue(undefined),
}));

const loadCrmAiOrgSettings = jest.fn();
jest.mock("@/lib/ai/crm-ai-settings", () => ({
  ...jest.requireActual<typeof import("@/lib/ai/crm-ai-settings")>("@/lib/ai/crm-ai-settings"),
  loadCrmAiOrgSettings: (...args: unknown[]) => loadCrmAiOrgSettings(...args),
}));

jest.mock("@/lib/ai/crm-memory.bridge", () => ({
  getCrmMemoryBridge: () => ({
    buildGuardContext: jest.fn().mockReturnValue({
      surface: "CRM",
      organizationId: "org-draft",
      conversationId: "conv-draft",
      channel: "EMAIL",
      locale: "en",
      requestId: "req-mem",
    }),
    retrieveFragments: jest.fn().mockResolvedValue([]),
  }),
}));

const findFirst = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    conversation: {
      findFirst: (...args: unknown[]) => findFirst(...args),
    },
  },
}));

import { DEFAULT_COMMERCIAL_POLICY } from "@/lib/ai/crm-commercial-policy";
import { crmGuardrailsBridge } from "@/lib/ai/crm-guardrails.bridge";
import { draftConversationReply } from "@/lib/ai/crm-llm-assist.service";
import type { CrmAiOrgSettings } from "@/lib/ai/crm-ai-settings";

const ORG = "org-draft";
const CONV_ID = "conv-draft";

function orgSettings(overrides: Partial<CrmAiOrgSettings> = {}): CrmAiOrgSettings {
  return {
    commercialPolicy: DEFAULT_COMMERCIAL_POLICY,
    aiGuardrailsPatch: {},
    llmAssistEnabled: true,
    ...overrides,
  };
}

function conversationFixture(lastInboundText: string) {
  return {
    id: CONV_ID,
    organizationId: ORG,
    channel: "email",
    externalChatId: "mailto:buyer@example.com",
    messages: [
      {
        direction: "IN",
        text: lastInboundText,
        sentAt: new Date("2026-12-26T12:00:00Z"),
      },
    ],
    lead: null,
  };
}

describe("draftConversationReply enforce + draft_only", () => {
  const baseInput = {
    organizationId: ORG,
    conversationId: CONV_ID,
    staffUserId: "staff-1",
    permissions: ["api:conversations.write", "api:llm_assist.draft"],
    locale: "en" as const,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.AI_GUARDRAILS_MODE;
    delete process.env.CRM_AI_GUARDRAILS_MODE;
    loadCrmAiOrgSettings.mockResolvedValue(
      orgSettings({
        commercialPolicy: {
          discountLevels: [{ maxDiscountPct: 5, approverRole: null }],
          allowedPaymentTerms: ["NET_30"],
        },
      }),
    );
    findFirst.mockResolvedValue(conversationFixture("Please send a quote with NET_30 terms."));
  });

  it("returns allowed staff draft with enforceBlocked=false and customer hold text", async () => {
    const result = await draftConversationReply(baseInput);
    expect(result.guardMode).toBe("enforce");
    expect(result.draftOnly).toBe(true);
    expect(result.enforceBlocked).toBe(false);
    expect(result.staffDraft).toContain("NET_30");
    expect(result.draftText).toContain("specialist");
    expect(result.draftText).not.toContain("NET_30");
  });

  it("blocks disallowed discount without leaking raw staff draft", async () => {
    const result = await draftConversationReply({
      ...baseInput,
      simulateDiscountPct: 25,
    });
    expect(result.enforceBlocked).toBe(true);
    expect(result.staffDraft).toContain("specialist");
    expect(result.staffDraft).not.toMatch(/25\s*%/);
  });

  it("blocks disallowed payment terms in the generated stub preview", async () => {
    findFirst.mockResolvedValue(
      conversationFixture("Please send a quote with NET_60 payment terms."),
    );
    const result = await draftConversationReply(baseInput);
    expect(result.paymentTermsViolation).toContain("NET_60");
    expect(result.enforceBlocked).toBe(true);
    expect(result.staffDraft).not.toContain("NET_60");
    expect(result.staffDraft).toContain("specialist");
  });

  it("redacts PII in staff draft for allowed outbound", async () => {
    findFirst.mockResolvedValue(
      conversationFixture("Please reply to buyer@example.com about NET_30 quote."),
    );
    const result = await draftConversationReply(baseInput);
    expect(result.enforceBlocked).toBe(false);
    expect(result.staffDraft).not.toContain("buyer@example.com");
    expect(result.draftText).not.toContain("buyer@example.com");
  });

  it("does not return unchecked rawDraft when outbound guardrails throw", async () => {
    const runOutbound = jest
      .spyOn(crmGuardrailsBridge, "runOutbound")
      .mockRejectedValue(new Error("guardrails outbound fault"));
    try {
      const result = await draftConversationReply(baseInput);
      expect(result.enforceBlocked).toBe(true);
      expect(result.staffDraft).toContain("specialist");
      expect(result.staffDraft).not.toContain("NET_30");
    } finally {
      runOutbound.mockRestore();
    }
  });
});