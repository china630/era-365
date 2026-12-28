import type { GuardRiskTier, GuardSurface } from "../types";
import type { CrmScenario, SupportScenario } from "./risk-tier";

export type RoutingDecision = {
  agentMayReply: boolean;
  requiresHuman: boolean;
  draftOnly: boolean;
  riskTier: GuardRiskTier;
};

export function defaultMatrixRoute(
  surface: GuardSurface,
  scenario: CrmScenario | SupportScenario,
): RoutingDecision {
  if (surface === "SUPPORT") {
    const s = scenario as SupportScenario;
    if (s === "CRITICAL_INCIDENT" || s === "ACCESS_BILLING") {
      return {
        agentMayReply: s === "CRITICAL_INCIDENT",
        requiresHuman: true,
        draftOnly: false,
        riskTier: "HIGH",
      };
    }
    if (s === "QUESTION" || s === "BUG" || s === "FEATURE") {
      return { agentMayReply: true, requiresHuman: false, draftOnly: false, riskTier: "LOW" };
    }
    return { agentMayReply: false, requiresHuman: true, draftOnly: false, riskTier: "MEDIUM" };
  }
  const c = scenario as CrmScenario;
  if (c === "PRODUCT_INFO") {
    return { agentMayReply: true, requiresHuman: false, draftOnly: false, riskTier: "LOW" };
  }
  if (c === "STATUS_REQUEST") {
    return { agentMayReply: true, requiresHuman: false, draftOnly: false, riskTier: "MEDIUM" };
  }
  if (c === "QUOTE_REQUEST" || c === "DISCOUNT_REQUEST" || c === "PRICE_REQUEST") {
    return { agentMayReply: true, requiresHuman: false, draftOnly: true, riskTier: "MEDIUM" };
  }
  if (c === "COMPLAINT" || c === "REFUND_REQUEST" || c === "CUSTOM_TERMS") {
    return { agentMayReply: false, requiresHuman: true, draftOnly: false, riskTier: "HIGH" };
  }
  return { agentMayReply: false, requiresHuman: true, draftOnly: false, riskTier: "MEDIUM" };
}