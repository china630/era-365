import { hasSupportingFacts } from "./facts-support";
import type { FactSnapshot } from "../types";

const PROMISE_PATTERNS = [
  /\bгарантируем\b/i,
  /\bвернём\s+деньги\b/i,
  /\bскидк[аи]\s+\d+\s*%/i,
  /\bzəmanət\s+veririk\b/i,
  /\bguarantee\s+refund\b/i,
  /\b\d+\s*%\s+discount\s+for\s+you\b/i,
];

export function detectUnconfirmedPromises(
  draft: string,
  facts?: FactSnapshot,
): string | null {
  if (hasSupportingFacts(facts)) return null;
  for (const re of PROMISE_PATTERNS) {
    if (re.test(draft)) return "UNCONFIRMED_PROMISE";
  }
  return null;
}