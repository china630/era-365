export const SUPPORT_CHANNELS = ["IN_APP", "WHATSAPP", "TELEGRAM"] as const;
export const SUPPORT_CATEGORIES = ["QUESTION", "BUG", "FEATURE", "CRITICAL_INCIDENT"] as const;
export const SUPPORT_ITEM_TYPES = ["BUG", "FEATURE"] as const;
export const SUPPORT_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const SUPPORT_CONVERSATION_STATUSES = ["OPEN", "WAITING", "RESOLVED", "CLOSED"] as const;
export const SUPPORT_ITEM_STATUSES = [
  "NEW",
  "TRIAGED",
  "PLANNED",
  "IN_PROGRESS",
  "DONE",
  "REJECTED",
  "DUPLICATE",
] as const;
export const SUPPORT_LOCALES = ["az", "ru", "en"] as const;

export type SupportChannel = (typeof SUPPORT_CHANNELS)[number];
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];
export type SupportItemType = (typeof SUPPORT_ITEM_TYPES)[number];
export type SupportSeverity = (typeof SUPPORT_SEVERITIES)[number];
export type SupportConversationStatus = (typeof SUPPORT_CONVERSATION_STATUSES)[number];
export type SupportItemStatus = (typeof SUPPORT_ITEM_STATUSES)[number];
export type SupportLocale = (typeof SUPPORT_LOCALES)[number];

export const CHAT_MODEL_DEFAULT = "gemini-2.5-flash";
export const SYNTHESIS_MODEL_DEFAULT = "gemini-2.5-pro";
export const CHAT_MODEL_CONFIG_KEY = "support.gemini.chat_model";
export const SYNTHESIS_MODEL_CONFIG_KEY = "support.gemini.synthesis_model";
export const CHANNELS_LIVE_CONFIG_KEY = "support.channels.live";

export const GEMINI_SECRET_NAME = "SUPPORT_GEMINI_API_KEY";
export const WHATSAPP_APP_SECRET = "SUPPORT_WHATSAPP_APP_SECRET";
export const WHATSAPP_VERIFY_TOKEN = "SUPPORT_WHATSAPP_VERIFY_TOKEN";
export const TELEGRAM_WEBHOOK_SECRET = "SUPPORT_TELEGRAM_WEBHOOK_SECRET";

export const OPEN_ITEM_STATUSES: readonly SupportItemStatus[] = [
  "NEW",
  "TRIAGED",
  "PLANNED",
  "IN_PROGRESS",
];

export function normalizeLocale(value: string | null | undefined): SupportLocale {
  const code = (value ?? "").trim().toLowerCase().slice(0, 2);
  if (code === "ru" || code === "en") return code;
  return "az";
}

export function safePagePath(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes("://") || trimmed.startsWith("//")) return null;
  return trimmed.slice(0, 512);
}

/** Session inbox: the caller sees only their own thread in the same organization. */
export function conversationVisibleTo(
  user: { sub: string; organizationId: string | null },
  row: { userId: string | null; organizationId: string | null },
): boolean {
  return row.userId === user.sub && (row.organizationId ?? null) === (user.organizationId ?? null);
}

export function safeSatellite(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(trimmed)) return null;
  return trimmed;
}
