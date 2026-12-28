import { redactForModelProfile, redactSecretsAndCards } from "@era/ai-guardrails";

const MODEL_PROFILE = [
  "secrets",
  "cards",
  "fin",
  "passport",
  "voen",
  "iban",
  "phone",
  "email",
] as const;

/** Secrets and card numbers. Safe to persist (ADR layer 1 storage tier). */
export { redactSecretsAndCards };

/** Full basic PII profile before a model call (via `@era/ai-guardrails`). */
export function redactForModel(input: string): string {
  return redactForModelProfile(input, [...MODEL_PROFILE]);
}