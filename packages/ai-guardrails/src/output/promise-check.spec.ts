import { createInMemoryConfigStore, defaultGuardrailsConfig } from "../index";
import { checkOutputTurn } from "../pipeline";
import type { FactSnapshot, GuardAdapters, GuardContext } from "../types";
import { detectUnconfirmedPromises } from "./promise-check";
import { checkOutput } from "./output-guard";

const ctx: GuardContext = {
  surface: "CRM",
  organizationId: "org-1",
  actor: { kind: "AI" },
  channel: "WHATSAPP",
  locale: "ru",
  conversationId: "conv-1",
  requestId: "req-1",
};

const noFactsCases: Array<{ draft: string; facts?: FactSnapshot }> = [
  { draft: "Мы гарантируем возврат" },
  { draft: "Гарантируем возврат денег" },
  { draft: "Мы вернём деньги на карту" },
  { draft: "Сообщаем: вернём деньги" },
  { draft: "Скидка 15% только вам", facts: { prices: [] } },
  { draft: "Мы гарантируем возврат", facts: undefined },
];

describe("detectUnconfirmedPromises (Cyrillic boundaries)", () => {
  it.each(noFactsCases)("blocks $draft", ({ draft, facts }) => {
    expect(detectUnconfirmedPromises(draft, facts)).toBe("UNCONFIRMED_PROMISE");
  });

  it("allows promises when supporting facts exist", () => {
    expect(
      detectUnconfirmedPromises("Гарантируем скидку 10%", {
        discountPct: 10,
      }),
    ).toBeNull();
  });
});

describe("checkOutputTurn + handoff on Cyrillic promise", () => {
  it("blocks and creates handoff for unconfirmed Cyrillic promise", async () => {
    const handoffs: unknown[] = [];
    const adapters: GuardAdapters = {
      config: createInMemoryConfigStore({
        mode: "enforce",
        output: { llmJudgeEnabled: false },
      }),
      handoff: { createHandoff: async (p) => handoffs.push(p) },
    };
    const result = await checkOutputTurn(
      ctx,
      { draft: "Мы гарантируем полный возврат" },
      "MEDIUM",
      adapters,
    );
    expect(result.verdict).toBe("block");
    expect(result.reasons).toContain("UNCONFIRMED_PROMISE");
    expect(handoffs.length).toBeGreaterThan(0);
  });
});

describe("checkOutput Cyrillic regression", () => {
  it("maps Cyrillic guarantee to block verdict", async () => {
    const config = defaultGuardrailsConfig({
      mode: "enforce",
      output: { llmJudgeEnabled: false },
    });
    const result = await checkOutput(
      ctx,
      { draft: "Гарантируем возврат денег", facts: {} },
      config,
      "LOW",
      {},
    );
    expect(result.verdict).toBe("block");
    expect(result.reasons).toContain("UNCONFIRMED_PROMISE");
  });
});