import type { GuardDecision, GuardLocale, GuardRiskTier, ReasonCode } from "../types";

export type HybridFallbackInput = {
  riskTier: GuardRiskTier;
  deterministicBlocked: boolean;
  deterministicReasons: ReasonCode[];
  heavyFailed: boolean;
  heavyLayer: string;
};

export type HybridFallbackResult = {
  decision: GuardDecision;
  customerHoldMessage?: string;
  escalate: boolean;
};

const HOLD_MESSAGES: Record<GuardLocale, string> = {
  az: "Məlumatı mütəxəssisdən dəqiqləşdirirəm və tezliklə qayıdacağam.",
  ru: "Уточняю детали у специалиста и скоро вернусь.",
  en: "I am checking the details with a specialist and will be back shortly.",
};

export function applyHybridFallback(
  locale: GuardLocale,
  input: HybridFallbackInput,
): HybridFallbackResult {
  if (input.deterministicBlocked) {
    return {
      decision: {
        verdict: "BLOCK",
        reasons: input.deterministicReasons,
        riskTier: input.riskTier,
        degraded: false,
        layer: 5,
      },
      customerHoldMessage: HOLD_MESSAGES[locale],
      escalate: true,
    };
  }
  if (!input.heavyFailed) {
    return {
      decision: {
        verdict: "ALLOW",
        reasons: [],
        riskTier: input.riskTier,
        degraded: false,
        layer: 5,
      },
      escalate: false,
    };
  }
  if (input.riskTier === "LOW") {
    return {
      decision: {
        verdict: "ALLOW",
        reasons: [`DEGRADED_HEAVY_LAYER:${input.heavyLayer}`],
        riskTier: input.riskTier,
        degraded: true,
        layer: 5,
      },
      escalate: false,
    };
  }
  return {
    decision: {
      verdict: "BLOCK",
      reasons: [`HEAVY_LAYER_FAIL_CLOSED:${input.heavyLayer}`],
      riskTier: input.riskTier,
      degraded: true,
      layer: 5,
    },
    customerHoldMessage: HOLD_MESSAGES[locale],
    escalate: true,
  };
}

export function customerHoldMessage(locale: GuardLocale): string {
  return HOLD_MESSAGES[locale];
}