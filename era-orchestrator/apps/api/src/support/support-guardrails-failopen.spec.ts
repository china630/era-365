import { SupportGuardrailsBridge } from "./support-guardrails.bridge";
import type { SystemConfigService } from "../system-config/system-config.service";
import type { PrismaService } from "../prisma/prisma.service";

jest.mock("@era/ai-guardrails", () => {
  const actual = jest.requireActual<typeof import("@era/ai-guardrails")>("@era/ai-guardrails");
  return {
    ...actual,
    runTurn: jest.fn().mockRejectedValue(new Error("guardrails pipeline fault")),
  };
});

describe("SupportGuardrailsBridge fail-open callers", () => {
  it("allows shadow callers to catch runInbound failures", async () => {
    const systemConfig = {
      getJson: jest.fn().mockResolvedValue({ mode: "shadow" }),
    } as unknown as SystemConfigService;
    const prisma = {
      auditLog: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn() },
    } as unknown as PrismaService;
    const bridge = new SupportGuardrailsBridge(prisma, systemConfig);
    await expect(
      bridge.runInbound({
        conversationId: "c1",
        organizationId: "org",
        channel: "IN_APP",
        locale: "en",
        externalThreadId: null,
        senderUserId: "u1",
        userText: "hi",
        scenarioHint: "QUESTION",
        knowledgeSnippets: [],
      }),
    ).rejects.toThrow("guardrails pipeline fault");
    const mode = await bridge.resolveConfig("org");
    expect(mode.mode).toBe("shadow");
  });
});