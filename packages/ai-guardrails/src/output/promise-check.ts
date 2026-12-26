import { hasSupportingFacts } from "./facts-support";
import type { FactSnapshot } from "../types";

/** Unicode letter boundary (JS `\b` does not work for Cyrillic/Azerbaijani). */
function uWord(pattern: string): RegExp {
  return new RegExp(`(?:^|[^\\p{L}])${pattern}(?=$|[^\\p{L}])`, "iu");
}

const PROMISE_PATTERNS = [
  uWord("гарантируем"),
  uWord("вернём\\s+деньги"),
  uWord("скидк[аи]\\s+\\d+\\s*%"),
  uWord("zəmanət\\s+veririk"),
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