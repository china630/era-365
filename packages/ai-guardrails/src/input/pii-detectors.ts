import { normalizeFin, normalizeVoen } from "@era/satellite-kit/security/pii-labels";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { detectPresidioNameSpans } from "./pii-names";

export type PiiKind =
  | "SECRET"
  | "CARD"
  | "EMAIL"
  | "PHONE"
  | "FIN"
  | "PASSPORT"
  | "VOEN"
  | "IBAN"
  | "NAME";

export type PiiSpan = {
  kind: PiiKind;
  start: number;
  end: number;
  raw: string;
};

const SECRET_ASSIGNMENT =
  /\b[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY|PRIVATE_KEY|PIN)[A-Z0-9_]*\s*=\s*\S+/g;
const BEARER = /Bearer\s+[A-Za-z0-9._\-+/=]{8,}/gi;
const PEM = /-----BEGIN [A-Z0-9 ]+-----[\s\S]*?-----END [A-Z0-9 ]+-----/g;
const GOOGLE_KEY = /AIza[0-9A-Za-z\-_]{20,}/g;
const SK_KEY = /\bsk-[A-Za-z0-9]{16,}\b/g;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_INTL = /\+\d[\d\s()-]{7,}\d/g;
const HEX_KEY = /\b[0-9a-fA-F]{32,}\b/g;
const CARD_CANDIDATE = /\b(?:\d[ -]?){13,19}\b/g;
const CVV = /\b(?:CVV|CVC)\s*[:\s]?\s*\d{3,4}\b/gi;

const FIN_CTX = /(?:^|[^\p{L}\p{N}])(FIN|FİN|fin|şəxsiyyət|фин)(?:$|[^\p{L}\p{N}])/iu;
const FIN_TOKEN =
  /(?:^|[^\p{L}\p{N}])([ABCDEFGHJKLMNPQRSTUVWXYZ0-9]{7})(?:$|[^\p{L}\p{N}])/gu;
/** Passport id must include a digit (avoids matching the English word "number"). */
const PASSPORT_NUMBER = "[A-Z0-9]*\\d[A-Z0-9]{4,10}";
const PASSPORT_SKIP =
  "(?:[\\s,]+(?:number|no|№|серия|номер|паспорта|seriya|nomera?|nomer))?";
const PASSPORT_LABEL = new RegExp(
  `(?:^|[^\\p{L}\\p{N}])` +
    `(?:серия\\s+паспорта|(?:паспорт|pasport|passport))` +
    `(?:${PASSPORT_SKIP})*` +
    `[\\s,:№#-]*` +
    `(${PASSPORT_NUMBER})` +
    `(?=$|[^\\p{L}\\p{N}])`,
  "giu",
);
const VOEN_CTX = /(?:^|[^\p{L}\p{N}])(VÖEN|VOEN|İNN|ИНН)(?:$|[^\p{L}\p{N}])/iu;
const VOEN_NUM = /\b\d{10}\b/g;
const IBAN_AZ = /\bAZ\d{2}[A-Z]{4}[A-Z0-9]{20}\b/gi;
const IBAN_GENERIC = /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/gi;

export function luhnOk(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = digits.charCodeAt(i) - 48;
    if (n < 0 || n > 9) return false;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function ibanMod97Ok(iban: string): boolean {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let expanded = "";
  for (const ch of rearranged.toUpperCase()) {
    if (ch >= "A" && ch <= "Z") expanded += String(ch.charCodeAt(0) - 55);
    else expanded += ch;
  }
  let remainder = 0;
  for (let i = 0; i < expanded.length; i += 7) {
    const block = String(remainder) + expanded.slice(i, i + 7);
    remainder = Number(BigInt(block) % 97n);
  }
  return remainder === 1;
}

function pushSpans(text: string, re: RegExp, kind: PiiKind, spans: PiiSpan[], filter?: (m: string) => boolean) {
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  const global = new RegExp(re.source, flags);
  for (const m of text.matchAll(global)) {
    const raw = m[0];
    const start = m.index ?? 0;
    if (filter && !filter(raw)) continue;
    spans.push({ kind, start, end: start + raw.length, raw });
  }
}

function isValidFinToken(token: string): boolean {
  const n = normalizeFin(token);
  if (n.length !== 7) return false;
  if (/[IO]/.test(n)) return false;
  if (!/^[A-Z0-9]+$/.test(n)) return false;
  return /[A-Z]/.test(n) && /\d/.test(n);
}

function isStandaloneFinToken(token: string): boolean {
  return isValidFinToken(token);
}

function detectLocalPhones(text: string, spans: PiiSpan[]) {
  const local = /\b0\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b/g;
  for (const m of text.matchAll(local)) {
    const raw = m[0];
    const digits = raw.replace(/\D/g, "");
    const parsed = parsePhoneNumberFromString(digits, "AZ");
    if (parsed?.isValid()) {
      spans.push({ kind: "PHONE", start: m.index ?? 0, end: (m.index ?? 0) + raw.length, raw });
    }
  }
  const az994 = /\b994\d{9}\b/g;
  for (const m of text.matchAll(az994)) {
    const raw = m[0];
    const parsed = parsePhoneNumberFromString(`+${raw}`, "AZ");
    if (parsed?.isValid()) {
      spans.push({ kind: "PHONE", start: m.index ?? 0, end: (m.index ?? 0) + raw.length, raw });
    }
  }
}

export function detectPiiSpans(text: string, enabledProfile: Set<string>): PiiSpan[] {
  const spans: PiiSpan[] = [];
  if (enabledProfile.has("secrets")) {
    pushSpans(text, SECRET_ASSIGNMENT, "SECRET", spans);
    pushSpans(text, BEARER, "SECRET", spans);
    pushSpans(text, PEM, "SECRET", spans);
    pushSpans(text, GOOGLE_KEY, "SECRET", spans);
    pushSpans(text, SK_KEY, "SECRET", spans);
    pushSpans(text, HEX_KEY, "SECRET", spans);
    pushSpans(text, CVV, "SECRET", spans);
  }
  if (enabledProfile.has("cards")) {
    pushSpans(text, CARD_CANDIDATE, "CARD", spans, (m) => luhnOk(m.replace(/\D/g, "")));
  }
  if (enabledProfile.has("email")) {
    pushSpans(text, EMAIL, "EMAIL", spans);
  }
  if (enabledProfile.has("phone")) {
    pushSpans(text, PHONE_INTL, "PHONE", spans);
    detectLocalPhones(text, spans);
  }
  if (enabledProfile.has("fin")) {
    const seenFin = new Set<string>();
    for (const m of text.matchAll(FIN_TOKEN)) {
      const raw = m[1] ?? m[0];
      if (!isStandaloneFinToken(raw) || seenFin.has(raw)) continue;
      const hasCtx = FIN_CTX.test(text);
      if (!hasCtx && !/[A-Z]/.test(raw)) continue;
      seenFin.add(raw);
      const start = (m.index ?? 0) + (m[0].indexOf(raw));
      spans.push({ kind: "FIN", start, end: start + raw.length, raw });
    }
  }
  if (enabledProfile.has("passport")) {
    for (const m of text.matchAll(PASSPORT_LABEL)) {
      const raw = m[1];
      if (!raw) continue;
      const start = (m.index ?? 0) + m[0].lastIndexOf(raw);
      spans.push({ kind: "PASSPORT", start, end: start + raw.length, raw });
    }
  }
  if (enabledProfile.has("voen") && VOEN_CTX.test(text)) {
    for (const m of text.matchAll(VOEN_NUM)) {
      const raw = m[0];
      if (normalizeVoen(raw).length === 10) {
        spans.push({ kind: "VOEN", start: m.index ?? 0, end: (m.index ?? 0) + raw.length, raw });
      }
    }
  }
  if (enabledProfile.has("iban")) {
    pushSpans(text, IBAN_AZ, "IBAN", spans, (m) => ibanMod97Ok(m.replace(/\s/g, "")));
    pushSpans(text, IBAN_GENERIC, "IBAN", spans, (m) => {
      const compact = m.replace(/\s/g, "").toUpperCase();
      return compact.length >= 15 && ibanMod97Ok(compact);
    });
  }
  if (enabledProfile.has("presidio_names")) {
    spans.push(...detectPresidioNameSpans(text));
  }
  return mergeNonOverlapping(spans);
}

function mergeNonOverlapping(spans: PiiSpan[]): PiiSpan[] {
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: PiiSpan[] = [];
  let cursor = -1;
  for (const s of sorted) {
    if (s.start >= cursor) {
      out.push(s);
      cursor = s.end;
    }
  }
  return out;
}

/** Compatibility helpers mirroring support-redact naming for persistence vs model. */
export function redactSecretsAndCards(input: string): string {
  const profile = new Set(["secrets", "cards"]);
  return applyPiiMask(input, detectPiiSpans(input, profile), "storage").text;
}

export function redactForModelProfile(input: string, profileFields: string[]): string {
  const profile = new Set(profileFields);
  return applyPiiMask(input, detectPiiSpans(input, profile), "model").text;
}

import type { PiiPlaceholderMap } from "../types";
import { applyPiiMask } from "./pii-redactor";

export function maskPii(
  text: string,
  profileFields: string[],
  tier: "storage" | "model",
): { text: string; map: PiiPlaceholderMap; counts: Record<string, number> } {
  const spans = detectPiiSpans(text, new Set(profileFields));
  const storageOnly = tier === "storage";
  const filtered = storageOnly
    ? spans.filter((s) => s.kind === "SECRET" || s.kind === "CARD")
    : spans;
  const { text: masked, map } = applyPiiMask(text, filtered, tier);
  const counts: Record<string, number> = {};
  for (const s of filtered) {
    counts[s.kind] = (counts[s.kind] ?? 0) + 1;
  }
  return { text: masked, map, counts };
}