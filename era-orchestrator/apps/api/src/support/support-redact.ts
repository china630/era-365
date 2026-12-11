const SECRET_ASSIGNMENT =
  /\b[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY|PRIVATE_KEY|PIN)[A-Z0-9_]*\s*=\s*\S+/g;
const BEARER = /Bearer\s+[A-Za-z0-9._\-+/=]{8,}/gi;
const PEM = /-----BEGIN [A-Z0-9 ]+-----[\s\S]*?-----END [A-Z0-9 ]+-----/g;
const GOOGLE_KEY = /AIza[0-9A-Za-z\-_]{20,}/g;
const SK_KEY = /\bsk-[A-Za-z0-9]{16,}\b/g;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /\+\d[\d\s()-]{7,}\d/g;
const HEX_KEY = /\b[0-9a-fA-F]{32,}\b/g;
const CARD_CANDIDATE = /\b(?:\d[ -]?){13,19}\b/g;

function luhnOk(digits: string): boolean {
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

function redactCards(input: string): string {
  return input.replace(CARD_CANDIDATE, (match) => {
    const digits = match.replace(/\D/g, "");
    if (!luhnOk(digits)) return match;
    return "[REDACTED_CARD]";
  });
}

/** Secrets and card numbers. Safe to persist. */
export function redactSecretsAndCards(input: string): string {
  return redactCards(
    input
      .replace(PEM, "[REDACTED_PEM]")
      .replace(BEARER, "Bearer [REDACTED]")
      .replace(GOOGLE_KEY, "[REDACTED_KEY]")
      .replace(SK_KEY, "[REDACTED_KEY]")
      .replace(SECRET_ASSIGNMENT, "[REDACTED_SECRET]")
      .replace(HEX_KEY, "[REDACTED_HEX]"),
  );
}

/** Secrets, cards, email, and phone. This is the only form sent to Gemini. */
export function redactForModel(input: string): string {
  return redactSecretsAndCards(input)
    .replace(EMAIL, "[REDACTED_EMAIL]")
    .replace(PHONE, "[REDACTED_PHONE]");
}
