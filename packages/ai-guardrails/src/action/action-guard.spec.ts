import { defaultGuardrailsConfig } from "../config/schema";
import { guardAction } from "./action-guard";
import type { GuardContext, GuardRuntimeState, ToolCallPayload } from "../types";

const ctx: GuardContext = {
  surface: "CRM",
  organizationId: "org-a",
  actor: {
    kind: "AI",
    permissions: ["crm.messages.send", "crm.quotes.write"],
  },
  channel: "WHATSAPP",
  locale: "ru",
  conversationId: "c1",
  requestId: "r1",
};

const state: GuardRuntimeState = {
  actionsThisConversation: 0,
  actionsThisHour: 0,
  idempotencyKeys: new Set(),
};

describe("layer 4 action guard", () => {
  it("blocks tenant mismatch", () => {
    const config = defaultGuardrailsConfig({
      mode: "enforce",
      actions: { allowlist: ["message_send"] },
    });
    const payload: ToolCallPayload = {
      actionType: "message_send",
      organizationId: "org-b",
    };
    const result = guardAction(ctx, payload, config, state);
    expect(result.decision.verdict).toBe("BLOCK");
  });

  it("evaluates discount policy from configuration without hardcoded tiers", () => {
    const config = defaultGuardrailsConfig({
      mode: "enforce",
      actions: {
        allowlist: ["quote_create"],
        discountPolicy: {
          levels: [
            { maxDiscountPct: 5, approverRole: null },
            { maxDiscountPct: 15, approverRole: "SALES_LEAD" },
          ],
        },
      },
    });
    const ok = guardAction(
      ctx,
      { actionType: "quote_create", params: { discountPct: 4 } },
      config,
      state,
    );
    expect(ok.decision.verdict).toBe("ALLOW");

    const approval = guardAction(
      ctx,
      { actionType: "quote_create", params: { discountPct: 10 } },
      config,
      { ...state, idempotencyKeys: new Set() },
    );
    expect(approval.decision.verdict).toBe("ESCALATE");

    const blocked = guardAction(
      ctx,
      { actionType: "quote_create", params: { discountPct: 40 } },
      config,
      { ...state, idempotencyKeys: new Set() },
    );
    expect(blocked.decision.verdict).toBe("BLOCK");
  });

  it("enforces draft_only send mode", () => {
    const config = defaultGuardrailsConfig({
      mode: "enforce",
      routing: { sendMode: { default: "draft_only" } },
      actions: { allowlist: ["message_send"] },
    });
    const result = guardAction(ctx, { actionType: "message_send" }, config, state);
    expect(result.decision.verdict).toBe("DRAFT_ONLY");
  });

  it("blocks memory read without organization filter", () => {
    const config = defaultGuardrailsConfig({ mode: "enforce", actions: { allowlist: ["memory_read"] } });
    const unbound: GuardContext = { ...ctx, organizationId: null, surface: "SUPPORT" };
    const result = guardAction(
      unbound,
      { actionType: "memory_read" },
      config,
      state,
    );
    expect(result.decision.verdict).toBe("BLOCK");
  });

  it("records shadow decisions without blocking", () => {
    const config = defaultGuardrailsConfig({
      mode: "shadow",
      actions: { allowlist: ["export_bulk"] },
    });
    const result = guardAction(ctx, { actionType: "export_bulk" }, config, state);
    expect(result.decision.shadowWould).toBe("BLOCK");
    expect(result.decision.verdict).toBe("ALLOW");
  });
});