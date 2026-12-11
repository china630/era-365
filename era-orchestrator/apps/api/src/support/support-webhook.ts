import { createHmac, timingSafeEqual } from "node:crypto";
import type { SupportChannel } from "./support.types";

export type InboundSupportMessage = {
  channel: SupportChannel;
  externalThreadId: string;
  body: string;
  metadata: Record<string, string>;
};

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

export function whatsAppSignatureOk(rawBody: Buffer | string, header: string | undefined, secret: string): boolean {
  if (!secret || !header) return false;
  const expected = `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
  return safeEqual(header.trim(), expected);
}

export function telegramTokenOk(header: string | undefined, secret: string): boolean {
  if (!secret || !header) return false;
  return safeEqual(header.trim(), secret);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function normalizeWhatsApp(body: unknown): InboundSupportMessage | null {
  const root = asRecord(body);
  const entry = Array.isArray(root?.entry) ? asRecord(root.entry[0]) : null;
  const change = entry && Array.isArray(entry.changes) ? asRecord(entry.changes[0]) : null;
  const value = change ? asRecord(change.value) : null;
  const message = value && Array.isArray(value.messages) ? asRecord(value.messages[0]) : null;
  if (!message) return null;
  const text = asRecord(message.text);
  const bodyText = typeof text?.body === "string" ? text.body : "";
  const from = typeof message.from === "string" ? message.from : "";
  if (!bodyText.trim() || !from.trim()) return null;
  return {
    channel: "WHATSAPP",
    externalThreadId: from.slice(0, 256),
    body: bodyText.slice(0, 4000),
    metadata: { provider: "whatsapp" },
  };
}

export function normalizeTelegram(body: unknown): InboundSupportMessage | null {
  const root = asRecord(body);
  const message = asRecord(root?.message) ?? asRecord(root?.edited_message);
  if (!message) return null;
  const chat = asRecord(message.chat);
  const chatId = chat && (typeof chat.id === "number" || typeof chat.id === "string") ? String(chat.id) : "";
  const text = typeof message.text === "string" ? message.text : "";
  if (!text.trim() || !chatId) return null;
  return {
    channel: "TELEGRAM",
    externalThreadId: chatId.slice(0, 256),
    body: text.slice(0, 4000),
    metadata: { provider: "telegram" },
  };
}

export type OutboundMode = "in_app" | "unconfigured" | "mock" | "live";

export function resolveOutboundMode(input: {
  channel: SupportChannel;
  hasCredential: boolean;
  live: boolean;
}): OutboundMode {
  if (input.channel === "IN_APP") return "in_app";
  if (!input.hasCredential) return "unconfigured";
  if (!input.live) return "mock";
  return "live";
}
