import type { PiiSpan } from "./pii-detectors";

/** Product / module / UI tokens — not person names (ADR §8.4.9 / §10.4). */
const ALLOWLIST_PHRASES = [
  "era 365",
  "era core",
  "hotel pms",
  "postgresql",
  "support chat",
  "data hub",
  "google gemini",
  "google workspace",
  "finance core",
  "f&b pos",
  "retail pos",
  "auto service",
  "bank cbs",
  "in app",
  "whatsapp",
  "telegram",
  "gemini flash",
  "support center",
  "night audit",
  "channel manager",
  "sales invoice",
  "room type",
  "reset password",
  "knowledge base",
  "credit note",
  "trial balance",
  "check in",
  "check out",
  "purchase order",
];

/** Role or intro words immediately before a name — not part of the PII span. */
const ROLE_PREFIX = new Set([
  "client",
  "customer",
  "user",
  "guest",
  "patient",
  "manager",
  "admin",
  "doctor",
  "menecer",
  "menedzher",
  "müştəri",
  "mustəri",
  "musteri",
  "istifadəçi",
  "istifadeci",
  "qonaq",
  "mənəcər",
  "mənecer",
  "клиент",
  "пользователь",
  "гость",
  "пациент",
  "менеджер",
  "врач",
  "use",
  "open",
  "database",
  "the",
  "for",
  "in",
  "my",
  "contact",
  "reach",
  "call",
  "from",
  "to",
  "about",
  "əlaqə",
  "üçün",
  "please",
  "with",
  "via",
  "менеджер",
]);

const WORD_RE =
  /[\p{Lu}][\p{L}]{1,28}(?:['\u2019-][\p{Lu}][\p{L}]{1,28})?/gu;

type WordToken = { word: string; start: number; end: number };

function normalizePhrase(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

function isAllowlistedPhrase(raw: string): boolean {
  const n = normalizePhrase(raw);
  if (ALLOWLIST_PHRASES.includes(n)) return true;
  for (const phrase of ALLOWLIST_PHRASES) {
    if (n === phrase || n.includes(phrase)) return true;
  }
  return false;
}

function looksLikeTechnicalToken(word: string): boolean {
  if (/^\d/.test(word)) return true;
  if (word.length <= 2) return true;
  if (/^[A-ZА-ЯЁƏŞÇĞÖÜİ]{2,}$/u.test(word)) return true;
  if (/[0-9_]/.test(word)) return true;
  return false;
}

function isLikelyPersonName(raw: string): boolean {
  if (isAllowlistedPhrase(raw)) return false;
  const parts = raw.trim().split(/\s+/);
  if (parts.length !== 2) return false;
  const lead = normalizePhrase(parts[0] ?? "");
  if (ROLE_PREFIX.has(lead)) return false;
  if (parts.some((p) => looksLikeTechnicalToken(p))) return false;
  return parts.every((p) => /[\p{L}]/u.test(p) && p.length >= 2);
}

function tokensForText(text: string): WordToken[] {
  const out: WordToken[] = [];
  for (const m of text.matchAll(WORD_RE)) {
    const start = m.index ?? 0;
    out.push({ word: m[0], start, end: start + m[0].length });
  }
  return out;
}

function gapIsWhitespaceOnly(text: string, from: number, to: number): boolean {
  return /^\s*$/.test(text.slice(from, to));
}

function pairSpan(text: string, a: WordToken, b: WordToken): PiiSpan | null {
  if (!gapIsWhitespaceOnly(text, a.end, b.start)) return null;
  const raw = text.slice(a.start, b.end);
  if (!isLikelyPersonName(raw)) return null;
  return { kind: "NAME", start: a.start, end: b.end, raw };
}

function spansFromTokens(text: string, tokens: WordToken[]): PiiSpan[] {
  const spans: PiiSpan[] = [];
  for (let i = 0; i + 1 < tokens.length; i += 1) {
    const first = tokens[i]!;
    const second = tokens[i + 1]!;
    if (ROLE_PREFIX.has(normalizePhrase(first.word)) && i + 2 < tokens.length) {
      const third = tokens[i + 2]!;
      const titled = pairSpan(text, second, third);
      if (titled) spans.push(titled);
      continue;
    }
    if (ROLE_PREFIX.has(normalizePhrase(first.word))) {
      continue;
    }
    const direct = pairSpan(text, first, second);
    if (direct) spans.push(direct);
  }
  return spans;
}

/** Deterministic full-name detection for AZ/RU/EN when `presidio_names` is enabled. */
export function detectPresidioNameSpans(text: string): PiiSpan[] {
  return spansFromTokens(text, tokensForText(text));
}