import { detectPiiSpans } from "../input/pii-detectors";

const SYSTEM_LEAK = /\b(system prompt|you are a helpful|chatSystemPrompt)\b/i;

export function detectOutputLeaks(draft: string, enabledProfile: string[]): string[] {
  const reasons: string[] = [];
  if (SYSTEM_LEAK.test(draft)) reasons.push("SYSTEM_PROMPT_LEAK");
  const spans = detectPiiSpans(draft, new Set(enabledProfile));
  if (spans.length > 0) reasons.push("PII_IN_OUTPUT");
  return reasons;
}