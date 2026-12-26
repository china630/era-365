import { CrmGuardrailsBridge } from "@/lib/ai/crm-guardrails.bridge";

jest.mock("@/lib/satellite-audit", () => ({
  recordAudit: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@era/ai-guardrails", () => {
  const actual = jest.requireActual<typeof import("@era/ai-guardrails")>("@era/ai-guardrails");
  return {
    ...actual,
    runTurn: jest.fn().mockRejectedValue(new Error("guardrails pipeline fault")),
  };
});

describe("CrmGuardrailsBridge fail-closed in enforce", () => {
  const bridge = new CrmGuardrailsBridge();

  it("rejects runInbound failures when org guard mode is enforce (default)", async () => {
    await expect(
      bridge.runInbound({
        organizationId: "org-enf",
        conversationId: "conv-1",
        channel: "whatsapp",
        locale: "en",
        staffUserId: "staff-1",
        permissions: ["api:conversations.read"],
        externalChatId: "wa:1",
        userText: "hi",
        scenarioHint: "OTHER",
        contextSnippets: [],
        orgSettings: {
          commercialPolicy: { discountLevels: [], allowedPaymentTerms: [] },
          aiGuardrailsPatch: {},
          llmAssistEnabled: true,
        },
      }),
    ).rejects.toThrow("guardrails pipeline fault");
  });

  it("allows shadow org patch callers to catch runInbound failures", async () => {
    await expect(
      bridge.runInbound({
        organizationId: "org-sh",
        conversationId: "conv-2",
        channel: "whatsapp",
        locale: "en",
        staffUserId: "staff-1",
        permissions: ["api:conversations.read"],
        externalChatId: "wa:2",
        userText: "hi",
        scenarioHint: "OTHER",
        contextSnippets: [],
        orgSettings: {
          commercialPolicy: { discountLevels: [], allowedPaymentTerms: [] },
          aiGuardrailsPatch: { mode: "shadow" },
          llmAssistEnabled: true,
        },
      }),
    ).rejects.toThrow("guardrails pipeline fault");
  });
});