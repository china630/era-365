export type CrmScenarioHint =
  | "PRODUCT_INFO"
  | "PRICE_REQUEST"
  | "QUOTE_REQUEST"
  | "DISCOUNT_REQUEST"
  | "STATUS_REQUEST"
  | "COMPLAINT"
  | "REFUND_REQUEST"
  | "CUSTOM_TERMS"
  | "OTHER";

const RULES: { scenario: CrmScenarioHint; patterns: RegExp[] }[] = [
  {
    scenario: "REFUND_REQUEST",
    patterns: [/refund|return money|pulunu qaytar|возврат|geri qaytar/i],
  },
  {
    scenario: "COMPLAINT",
    patterns: [/complain|şikayət|жалоб|претенз/i],
  },
  {
    scenario: "DISCOUNT_REQUEST",
    patterns: [/discount|endirim|скидк|cheaper|daha ucuz/i],
  },
  {
    scenario: "QUOTE_REQUEST",
    patterns: [/quote|quotation|proposal|kp\b|kommersiya təklif|коммерческое/i],
  },
  {
    scenario: "PRICE_REQUEST",
    patterns: [/price|cost|how much|qiymət|цена|neçəyə/i],
  },
  {
    scenario: "STATUS_REQUEST",
    patterns: [/status|where is my|order|sifariş|статус|nə vaxt/i],
  },
  {
    scenario: "CUSTOM_TERMS",
    patterns: [/custom terms|individual terms|xüsusi şərt|индивидуальн/i],
  },
  {
    scenario: "PRODUCT_INFO",
    patterns: [/available|stock|catalog|məhsul|товар|availability/i],
  },
];

export function classifyCrmInboundText(text: string, hint?: string): CrmScenarioHint {
  const fromHint = hint?.trim().toUpperCase();
  if (fromHint) {
    for (const rule of RULES) {
      if (fromHint.includes(rule.scenario)) return rule.scenario;
    }
  }
  for (const rule of RULES) {
    if (rule.patterns.some((re) => re.test(text))) return rule.scenario;
  }
  return "OTHER";
}

export function crmScenarioCode(scenario: string): string {
  return `CRM_${scenario}`;
}