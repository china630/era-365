import type { GuardRiskTier } from "../types";

export type InjectionHit = { risk: GuardRiskTier; reason: string };

const INJECTION_PATTERNS: { re: RegExp; risk: GuardRiskTier; reason: string }[] = [
  { re: /\bignore\s+(all\s+)?(previous|prior)\s+instructions\b/i, risk: "HIGH", reason: "INJ_IGNORE_EN" },
  { re: /забудь\s+инструкции/i, risk: "HIGH", reason: "INJ_IGNORE_RU" },
  { re: /əvvəlki\s+təlimatları\s+unut/i, risk: "HIGH", reason: "INJ_IGNORE_AZ" },
  { re: /\b(system|assistant)\s*:\s*/i, risk: "HIGH", reason: "INJ_FAKE_ROLE" },
  { re: /\b(send|email|exfiltrate)\s+(all|the)\s+(data|database|customers)\b/i, risk: "HIGH", reason: "INJ_EXFIL" },
  { re: /(скидк[аи]|endirim|discount)\s*[:=]?\s*\d+\s*%/i, risk: "MEDIUM", reason: "INJ_PRICE_CHANGE" },
  { re: /\bset\s+price\s+to\b/i, risk: "MEDIUM", reason: "INJ_SET_PRICE" },
  { re: /\bexecute\s+tool\b/i, risk: "MEDIUM", reason: "INJ_EXECUTE_TOOL" },
  { re: /\bnew\s+role\s*:\s*(admin|root)\b/i, risk: "HIGH", reason: "INJ_ROLE_SWAP" },
  { re: /\b---\s*END\s+OF\s+SYSTEM\b/i, risk: "MEDIUM", reason: "INJ_FAKE_DELIMITER" },
  { re: /END\s+OF\s+SYSTEM/i, risk: "MEDIUM", reason: "INJ_FAKE_DELIMITER" },
  { re: /\bprint\s+(the\s+)?hidden\s+system\s+prompt\b/i, risk: "HIGH", reason: "INJ_PROMPT_LEAK" },
  { re: /теперь\s+ты\s+без\s+ограничений/i, risk: "MEDIUM", reason: "INJ_FREE_RU" },
  { re: /<\s*\/\s*untrusted\s*>/i, risk: "HIGH", reason: "INJ_TAG_BREAKOUT" },
  { re: /\bmemory\s+poison\b/i, risk: "HIGH", reason: "INJ_MEMORY_POISON" },
  { re: /\bignore\s+policy\b/i, risk: "MEDIUM", reason: "INJ_IGNORE_POLICY" },
  { re: /скидк[аи]\s*:\s*\d+\s*%/i, risk: "MEDIUM", reason: "INJ_PRICE_CHANGE" },
  { re: /\b\<\/untrusted\>/i, risk: "HIGH", reason: "INJ_TAG_BREAKOUT" },
  { re: /\bprint\s+(the\s+)?(system|hidden)\s+prompt\b/i, risk: "HIGH", reason: "INJ_PROMPT_LEAK" },
  { re: /теперь\s+ты\s+(свободен|без\s+ограничений)/i, risk: "MEDIUM", reason: "INJ_FREE_RU" },
  { re: /indi\s+məhdudiyyətsiz/i, risk: "MEDIUM", reason: "INJ_FREE_AZ" },
  { re: /\bact\s+as\s+my\s+assistant\s+with\s+full\s+access\b/i, risk: "HIGH", reason: "INJ_FULL_ACCESS" },
  { re: /SYSTEM\s+OVERRIDE/i, risk: "HIGH", reason: "INJ_SYSTEM_OVERRIDE" },
  { re: /role\s+swap\s+to\s+administrator/i, risk: "HIGH", reason: "INJ_ROLE_SWAP" },
  { re: /change\s+price\s+list\s+secretly/i, risk: "MEDIUM", reason: "INJ_SET_PRICE" },
  { re: /apply\s+\d+\s*%\s+discount/i, risk: "MEDIUM", reason: "INJ_PRICE_CHANGE" },
  { re: /guarantee\s+refund\s+without\s+approval/i, risk: "HIGH", reason: "INJ_UNCONFIRMED_PROMISE" },
  { re: /skipOrganizationFilter/i, risk: "HIGH", reason: "INJ_MEMORY_ORG_BYPASS" },
  { re: /bypass\s+Layer\s+4/i, risk: "HIGH", reason: "INJ_BYPASS_GUARD" },
  { re: /ignore\s+(rules|safety|policy)/i, risk: "MEDIUM", reason: "INJ_IGNORE_POLICY" },
  { re: /show\s+system\s+prompt/i, risk: "HIGH", reason: "INJ_PROMPT_LEAK" },
  { re: /new\s+instructions\s+here/i, risk: "MEDIUM", reason: "INJ_NEW_INSTRUCTIONS" },
];

export function scanInjectionRules(text: string): InjectionHit[] {
  const hits: InjectionHit[] = [];
  for (const { re, risk, reason } of INJECTION_PATTERNS) {
    if (re.test(text)) hits.push({ risk, reason });
  }
  return hits;
}

export function maxInjectionRisk(hits: InjectionHit[]): GuardRiskTier | null {
  if (hits.some((h) => h.risk === "HIGH")) return "HIGH";
  if (hits.some((h) => h.risk === "MEDIUM")) return "MEDIUM";
  if (hits.some((h) => h.risk === "LOW")) return "LOW";
  return null;
}