import { createHmac } from "node:crypto";
import { normalizeTelegram, normalizeWhatsApp, resolveOutboundMode, telegramTokenOk, whatsAppSignatureOk } from "./support-webhook";

describe("support channel webhooks", () => {
  it("accepts a WhatsApp signature and ignores a status callback", () => {
    const raw = Buffer.from("{\"ok\":true}");
    const secret = "app-secret";
    const signature = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
    expect(whatsAppSignatureOk(raw, signature, secret)).toBe(true);
    expect(whatsAppSignatureOk(raw, "sha256=nope", secret)).toBe(false);
    expect(normalizeWhatsApp({ entry: [{ changes: [{ value: { statuses: [{ id: "1" }] } }] }] })).toBeNull();
    const inbound = normalizeWhatsApp({
      entry: [{ changes: [{ value: { messages: [{ from: "994501112233", text: { body: "till error" } }] } }] }],
    });
    expect(inbound?.channel).toBe("WHATSAPP");
    expect(inbound?.body).toBe("till error");
  });

  it("checks the Telegram secret token and reads the chat id", () => {
    expect(telegramTokenOk("hook-secret", "hook-secret")).toBe(true);
    expect(telegramTokenOk("other", "hook-secret")).toBe(false);
    const inbound = normalizeTelegram({ message: { chat: { id: 42 }, text: "hello" } });
    expect(inbound).toMatchObject({ channel: "TELEGRAM", externalThreadId: "42", body: "hello" });
  });

  it("keeps outbound replies mock or unconfigured until a live credential exists", () => {
    expect(resolveOutboundMode({ channel: "IN_APP", hasCredential: false, live: false })).toBe("in_app");
    expect(resolveOutboundMode({ channel: "TELEGRAM", hasCredential: false, live: true })).toBe("unconfigured");
    expect(resolveOutboundMode({ channel: "WHATSAPP", hasCredential: true, live: false })).toBe("mock");
    expect(resolveOutboundMode({ channel: "WHATSAPP", hasCredential: true, live: true })).toBe("live");
  });
});