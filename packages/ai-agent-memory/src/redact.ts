import {
  defaultGuardrailsConfig,
  detectPiiSpans,
  redactForModelProfile,
} from "@era/ai-guardrails";

const DEFAULT_CONFIG = defaultGuardrailsConfig();

export const DEFAULT_PII_SCRUB_VERSION = DEFAULT_CONFIG.policyVersion;

const BASIC_PROFILE = DEFAULT_CONFIG.pii.profile;

/**
 * Layer-1 redaction before any memory persistence or embedding (ADR §6.1).
 * Does not add `<untrusted-memory>` framing (that happens on read via guardrails).
 */
export function redactTextForMemoryStorage(text: string): string {
  return redactForModelProfile(text, [...BASIC_PROFILE]);
}

export function assertNoRawPiiPatterns(text: string): void {
  const spans = detectPiiSpans(text, new Set(BASIC_PROFILE));
  if (spans.length > 0) {
    throw new Error(
      `PII still present after scrub: ${spans.map((s) => s.kind).join(",")}`,
    );
  }
}

/** Scrub JSON-serializable SOP payloads before persistence. */
export function redactJsonForMemoryStorage(value: unknown): unknown {
  const serialized = typeof value === "string" ? value : JSON.stringify(value);
  const redacted = redactTextForMemoryStorage(serialized);
  assertNoRawPiiPatterns(redacted);
  try {
    return JSON.parse(redacted) as unknown;
  } catch {
    return redacted;
  }
}

export function redactStringListForMemoryStorage(values: string[]): string[] {
  return values.map((item) => {
    const redacted = redactTextForMemoryStorage(item);
    assertNoRawPiiPatterns(redacted);
    return redacted;
  });
}