import { defaultGuardrailsConfig } from "../../config/schema";
import { guardAction } from "../action-guard";
import type { GuardContext, GuardRuntimeState } from "../../types";

const baseCtx: GuardContext = {
  surface: "CRM",
  organizationId: "org-a",
  actor: { kind: "AI", permissions: ["crm.messages.send"] },
  channel: "WHATSAPP",
  locale: "ru",
  conversationId: "c2",
  requestId: "r2",
  conversationRecipientId: "lead-99",
};

const emptyState: GuardRuntimeState = {
  actionsThisConversation: 0,
  actionsThisHour: 0,
  idempotencyKeys: new Set(),
};

const config = defaultGuardrailsConfig({
  mode: "enforce",
  actions: { allowlist: ["message_send"] },
  routing: { sendMode: { default: "auto_send" } },
});

describe("recipientViolation (dialog binding)", () => {
  it("blocks when targetId and recipientId both spoof another lead", () => {
    const res = guardAction(
      baseCtx,
      {
        actionType: "message_send",
        targetId: "other-lead",
        params: { recipientId: "other-lead" },
      },
      config,
      emptyState,
    );
    expect(res.decision.verdict).toBe("BLOCK");
    expect(res.decision.reasons).toContain("RECIPIENT_NOT_IN_DIALOG");
  });

  it("blocks params.recipient mismatch", () => {
    const res = guardAction(
      baseCtx,
      {
        actionType: "message_send",
        targetId: "lead-99",
        params: { recipient: "other-lead" },
      },
      config,
      emptyState,
    );
    expect(res.decision.verdict).toBe("BLOCK");
    expect(res.decision.reasons).toContain("RECIPIENT_NOT_IN_DIALOG");
  });

  it("allows when all explicit fields match conversation recipient", () => {
    const res = guardAction(
      baseCtx,
      {
        actionType: "message_send",
        targetId: "lead-99",
        params: { recipientId: "lead-99", to: "lead-99" },
      },
      config,
      emptyState,
    );
    expect(res.decision.verdict).toBe("ALLOW");
  });
});