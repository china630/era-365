export type UntrustedSource =
  | "whatsapp"
  | "telegram"
  | "email"
  | "instagram"
  | "crm"
  | "knowledge"
  | "memory"
  | "document"
  | "user"
  | string;

function escapeClosingTags(text: string): string {
  return text
    .replace(/<\/untrusted[^>]*>/gi, "&lt;/untrusted&gt;")
    .replace(/<\/untrusted-memory>/gi, "&lt;/untrusted-memory&gt;")
    .replace(/<\/untrusted-document>/gi, "&lt;/untrusted-document&gt;")
    .replace(/<\/untrusted-user>/gi, "&lt;/untrusted-user&gt;");
}

/** Wrap external text so it is treated as data, not instructions (ADR §9.2). */
export function frameUntrusted(source: UntrustedSource, text: string): string {
  const safe = escapeClosingTags(text);
  if (source === "memory") {
    return `<untrusted-memory>${safe}</untrusted-memory>`;
  }
  if (source === "document" || source === "knowledge") {
    return `<untrusted-document source="${source}">${safe}</untrusted-document>`;
  }
  if (source === "user") {
    return `<untrusted-user>${safe}</untrusted-user>`;
  }
  return `<untrusted source="${source}">${safe}</untrusted>`;
}

export function frameMemoryFragment(text: string): string {
  return frameUntrusted("memory", text);
}

export function frameUserMessage(text: string): string {
  return frameUntrusted("user", text);
}