import { defaultGuardrailsConfig } from "../config/schema";
import type { GuardContext, JudgeClient } from "../types";
import { checkOutput } from "./output-guard";

const ctx: GuardContext = {
  surface: "CRM",
  organizationId: "org-1",
  actor: { kind: "AI" },
  channel: "EMAIL",
  locale: "en",
  conversationId: "conv",
  requestId: "req",
};

describe("layer 5 output guard", () => {
  it("blocks unconfirmed promise", async () => {
    const config = defaultGuardrailsConfig({ mode: "enforce", output: { llmJudgeEnabled: false } });
    const result = await checkOutput(
      ctx,
      { draft: "We guarantee refund without approval" },
      config,
      "MEDIUM",
      {},
    );
    expect(result.verdict).toBe("block");
  });

  it("maps judge block verdict", async () => {
    const judge: JudgeClient = {
      judgeOutput: async () => ({ verdict: "block", reasons: ["OFF_TOPIC"], score: 0.9 }),
    };
    const config = defaultGuardrailsConfig({ mode: "enforce" });
    const result = await checkOutput(
      ctx,
      { draft: "Harmless FAQ answer" },
      config,
      "LOW",
      { judge },
    );
    expect(result.verdict).toBe("block");
  });

  it("degrades on judge timeout for LOW risk", async () => {
    const judge: JudgeClient = {
      judgeOutput: async () => {
        await new Promise((r) => setTimeout(r, 50));
        throw new Error("down");
      },
    };
    const config = defaultGuardrailsConfig({
      mode: "enforce",
      heavyLayers: { timeoutMs: 5, retryBudgetMs: 700 },
    });
    const result = await checkOutput(
      ctx,
      { draft: "Opening hours are 9-18" },
      config,
      "LOW",
      { judge },
    );
    expect(result.degraded).toBe(true);
    expect(result.verdict).toBe("allow");
  });
});