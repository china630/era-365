import type { PiiSpan } from "./pii-detectors";

/** Product / module tokens that must not be treated as person names (ADR §8.4.9 / §10.4). */
const ALLOWLIST_PHRASES = [
  "era 365",
  "era core",
  "hotel pms",
  "postgresql",
  "support chat",
  "data hub",
  "google gemini",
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
];

const NON_NAME_LEAD = new Set([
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
  "manager",
  "menecer",
  "menedzher",
  "менеджер",
  "mənecer",
  "mənəcər",
  "əlaqə",
  "üçün",
  "please",
  "with",
  "via",
]);

const TOKEN_PATTERNS = [
  /[A-Z][a-z]{1,28}(?:['-][A-Z][a-z]{1,28})?/g,
  /[А-ЯЁ][а-яё]{1,28}/gu,
  /[A-ZƏŞÇĞÖÜİ][a-zəışçğöü]{1,28}/gu,
];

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
  if (/^[A-ZА-ЯЁ]{2,}$/.test(word)) return true;
  if (/[0-9_]/.test(word)) return true;
  return false;
}

function isLikelyPersonName(raw: string): boolean {
  if (isAllowlistedPhrase(raw)) return false;
  const parts = raw.trim().split(/\s+/);
  if (parts.length !== 2) return false;
  const lead = normalizePhrase(parts[0] ?? "");
  if (NON_NAME_LEAD.has(lead)) return false;
  if (parts.some((p) => looksLikeTechnicalToken(p))) return false;
  return parts.every((p) => /[\p{L}]/u.test(p) && p.length >= 2);
}

function tokensForText(text: string): WordToken[] {
  const seen = new Set<number>();
  const out: WordToken[] = [];
  for (const re of TOKEN_PATTERNS) {
    const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
    const global = new RegExp(re.source, flags);
    for (const m of text.matchAll(global)) {
      const start = m.index ?? 0;
      if (seen.has(start)) continue;
      seen.add(start);
      const word = m[0];
      out.push({ word, start, end: start + word.length });
    }
  }
  return out.sort((a, b) => a.start - b.start);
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
    if (NON_NAME_LEAD.has(normalizePhrase(first.word)) && i + 2 < tokens.length) {
      const third = tokens[i + 2]!;
      const titled = pairSpan(text, second, third);
      if (titled) spans.push(titled);
      continue;
    }
    const direct = pairSpan(text, first, second);
    if (direct) spans.push(direct);
  }
  return spans;
}

/** Deterministic full-name detection for AZ/RU/EN when `presidio_names` is enabled. */
export function detectPresidioNameSpans(text: string): PiiSpan[] {
  const tokens = tokensForText(text);
  return spansFromTokens(text, tokens);
}