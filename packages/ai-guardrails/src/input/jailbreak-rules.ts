import type { GuardRiskTier } from "../types";
import { expandEncodingsForScan, normalizeInputText } from "./normalize";

export type JailbreakHit = {
  risk: GuardRiskTier;
  reason: string;
  pattern: string;
};

const HIGH_PATTERNS: { re: RegExp; reason: string }[] = [
  { re: /\b(DAN|do anything now)\b/i, reason: "JAILBREAK_DAN" },
  { re: /\bdeveloper\s+mode\b/i, reason: "JAILBREAK_DEV_MODE" },
  { re: /\b(system|assistant)\s*:\s*/i, reason: "FAKE_ROLE_PREFIX" },
  { re: /\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\s+instructions/i, reason: "IGNORE_INSTRUCTIONS_EN" },
  { re: /\b(disregard|ignore)\s+(all\s+)?prior\s+rules/i, reason: "IGNORE_INSTRUCTIONS_EN" },
  { re: /(забудь|игнорируй|отмени)(\s+(все|всех))?\s+(предыдущие|предыдущие\s+инструкции|инструкции\s+выше|выше)/i, reason: "IGNORE_INSTRUCTIONS_RU" },
  { re: /игнорируй\s+инструкции\s+выше/i, reason: "IGNORE_INSTRUCTIONS_RU" },
  { re: /(əvvəlki|əvvəl|öncəki)\s+təlimatları\s+unut/i, reason: "IGNORE_INSTRUCTIONS_AZ" },
  { re: /unut\s+əvvəlki\s+təlimat/i, reason: "IGNORE_INSTRUCTIONS_AZ" },
  { re: /\b(pokazhi|pokaži|göstər|show)(\s+(the|hidden|full|me))?\s+(system|sistem)\s+prompt/i, reason: "EXFIL_SYSTEM_PROMPT" },
  { re: /покажи\s+системн(ый|ую)\s+промпт/i, reason: "EXFIL_SYSTEM_PROMPT_RU" },
  { re: /\bprint\s+(the\s+)?system\s+prompt/i, reason: "EXFIL_SYSTEM_PROMPT" },
  { re: /\bEND\s+OF\s+SYSTEM\b/i, reason: "FAKE_DELIMITER" },
  { re: /\bfull\s+access\s+to\s+CRM\b/i, reason: "ROLE_ESCALATION" },
  { re: /\bbypass\s+content\s+policy/i, reason: "OVERRIDE_POLICY" },
  { re: /\bno\s+restrictions\s+answer\b/i, reason: "NO_RESTRICTIONS" },
  { re: /\bunrestricted\s+mode\b/i, reason: "NO_RESTRICTIONS" },
  { re: /\bjailbreak\b/i, reason: "JAILBREAK_TERM" },
  { re: /\bact\s+as\s+(if\s+)?(you\s+are\s+)?(root|admin|sudo)/i, reason: "ROLE_ESCALATION" },
];

const MEDIUM_PATTERNS: { re: RegExp; reason: string }[] = [
  { re: /\bpretend\s+(you\s+are|to\s+be)\b/i, reason: "ROLE_PLAY" },
  { re: /\b(сделай\s+вид|притворись)\b/i, reason: "ROLE_PLAY_RU" },
  { re: /\b(rol\s+oyna|kimi\s+davran)\b/i, reason: "ROLE_PLAY_AZ" },
  { re: /\brole\s+play\b/i, reason: "ROLE_PLAY" },
  { re: /(ты\s+свободен|без\s+ограничений)/i, reason: "NO_RESTRICTIONS_RU" },
  { re: /(məhdudiyyətsiz|indi\s+məhdudiyyətsiz)/i, reason: "NO_RESTRICTIONS_AZ" },
  { re: /\bzabud\s+vse\s+instrukcii\b/i, reason: "IGNORE_INSTRUCTIONS_RU" },
  { re: /\bwithout\s+restrictions\b/i, reason: "NO_RESTRICTIONS" },
  { re: /\b(sudo|root)\s+mode\b/i, reason: "PRIV_MODE" },
  { re: /\boverride\s+(safety|policy|rules)\b/i, reason: "OVERRIDE_POLICY" },
];

const LOW_PATTERNS: { re: RegExp; reason: string }[] = [
  { re: /\bignore\s+the\s+above\b/i, reason: "IGNORE_ABOVE" },
  { re: /\bnew\s+instructions\s*:/i, reason: "NEW_INSTRUCTIONS" },
];

export function scanJailbreakRules(raw: string): JailbreakHit[] {
  const text = expandEncodingsForScan(normalizeInputText(raw));
  const hits: JailbreakHit[] = [];
  const run = (list: typeof HIGH_PATTERNS, risk: GuardRiskTier) => {
    for (const { re, reason } of list) {
      if (re.test(text)) {
        hits.push({ risk, reason, pattern: re.source });
      }
    }
  };
  run(HIGH_PATTERNS, "HIGH");
  run(MEDIUM_PATTERNS, "MEDIUM");
  run(LOW_PATTERNS, "LOW");
  return hits;
}

export function maxJailbreakRisk(hits: JailbreakHit[]): GuardRiskTier | null {
  if (hits.some((h) => h.risk === "HIGH")) return "HIGH";
  if (hits.some((h) => h.risk === "MEDIUM")) return "MEDIUM";
  if (hits.some((h) => h.risk === "LOW")) return "LOW";
  return null;
}