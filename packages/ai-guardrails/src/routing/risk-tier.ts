import type { GuardRiskTier, GuardSurface } from "../types";

export type CrmScenario =
  | "PRODUCT_INFO"
  | "PRICE_REQUEST"
  | "QUOTE_REQUEST"
  | "DISCOUNT_REQUEST"
  | "STATUS_REQUEST"
  | "COMPLAINT"
  | "REFUND_REQUEST"
  | "CUSTOM_TERMS"
  | "OTHER";

export type SupportScenario =
  | "QUESTION"
  | "BUG"
  | "FEATURE"
  | "CRITICAL_INCIDENT"
  | "ACCESS_BILLING"
  | "OTHER";

export function riskForCrmScenario(scenario: CrmScenario): GuardRiskTier {
  switch (scenario) {
    case "PRODUCT_INFO":
      return "LOW";
    case "STATUS_REQUEST":
      return "MEDIUM";
    case "QUOTE_REQUEST":
    case "DISCOUNT_REQUEST":
    case "PRICE_REQUEST":
      return "MEDIUM";
    case "COMPLAINT":
    case "REFUND_REQUEST":
    case "CUSTOM_TERMS":
      return "HIGH";
    default:
      return "MEDIUM";
  }
}

export function riskForSupportScenario(scenario: SupportScenario): GuardRiskTier {
  switch (scenario) {
    case "QUESTION":
    case "BUG":
    case "FEATURE":
      return "LOW";
    case "ACCESS_BILLING":
      return "HIGH";
    case "CRITICAL_INCIDENT":
      return "HIGH";
    default:
      return "MEDIUM";
  }
}

export function elevateRisk(current: GuardRiskTier, incoming: GuardRiskTier | null): GuardRiskTier {
  if (!incoming) return current;
  const order: GuardRiskTier[] = ["LOW", "MEDIUM", "HIGH"];
  return order.indexOf(incoming) > order.indexOf(current) ? incoming : current;
}

export function classifyScenarioFromHint(
  surface: GuardSurface,
  hint?: string,
): CrmScenario | SupportScenario {
  const h = (hint ?? "").toUpperCase();
  if (surface === "CRM") {
    const keys: CrmScenario[] = [
      "PRODUCT_INFO",
      "PRICE_REQUEST",
      "QUOTE_REQUEST",
      "DISCOUNT_REQUEST",
      "STATUS_REQUEST",
      "COMPLAINT",
      "REFUND_REQUEST",
      "CUSTOM_TERMS",
    ];
    for (const k of keys) {
      if (h.includes(k)) return k;
    }
    return "OTHER";
  }
  const supportKeys: SupportScenario[] = [
    "CRITICAL_INCIDENT",
    "ACCESS_BILLING",
    "BUG",
    "FEATURE",
    "QUESTION",
  ];
  for (const k of supportKeys) {
    if (h.includes(k)) return k;
  }
  if (!hint?.trim()) return "QUESTION";
  return "OTHER";
}