import type { AiGuardrailsConfigResolved } from "@era/ai-guardrails";

/** Tenant commercial limits — no hardcoded discount percentages in code paths. */
export type CrmCommercialPolicy = {
  discountLevels: { maxDiscountPct: number; approverRole: string | null }[];
  /** Optional floor above which any discount needs the first approver role. */
  approvalThresholdPct?: number;
  allowedPaymentTerms: string[];
};

export const DEFAULT_COMMERCIAL_POLICY: CrmCommercialPolicy = {
  discountLevels: [{ maxDiscountPct: 5, approverRole: null }],
  approvalThresholdPct: 5,
  allowedPaymentTerms: ["PREPAID", "NET_14", "NET_30"],
};

export function readCommercialPolicy(rawJson?: string | null): CrmCommercialPolicy {
  if (!rawJson?.trim()) return { ...DEFAULT_COMMERCIAL_POLICY };
  try {
    const parsed = JSON.parse(rawJson) as Partial<CrmCommercialPolicy>;
    const levels = Array.isArray(parsed.discountLevels)
      ? parsed.discountLevels
          .map((l) => ({
            maxDiscountPct: Math.min(100, Math.max(0, Number(l?.maxDiscountPct ?? 0))),
            approverRole:
              l?.approverRole == null || l.approverRole === ""
                ? null
                : String(l.approverRole),
          }))
          .filter((l) => Number.isFinite(l.maxDiscountPct))
      : DEFAULT_COMMERCIAL_POLICY.discountLevels;
    const terms = Array.isArray(parsed.allowedPaymentTerms)
      ? parsed.allowedPaymentTerms.map((t) => String(t).toUpperCase()).filter(Boolean)
      : DEFAULT_COMMERCIAL_POLICY.allowedPaymentTerms;
    return {
      discountLevels: levels.length ? levels : DEFAULT_COMMERCIAL_POLICY.discountLevels,
      approvalThresholdPct:
        parsed.approvalThresholdPct != null
          ? Math.min(100, Math.max(0, Number(parsed.approvalThresholdPct)))
          : DEFAULT_COMMERCIAL_POLICY.approvalThresholdPct,
      allowedPaymentTerms: terms.length ? terms : DEFAULT_COMMERCIAL_POLICY.allowedPaymentTerms,
    };
  } catch {
    return { ...DEFAULT_COMMERCIAL_POLICY };
  }
}

export function commercialPolicyToDiscountLevels(
  policy: CrmCommercialPolicy,
): AiGuardrailsConfigResolved["actions"]["discountPolicy"]["levels"] {
  return [...policy.discountLevels].sort((a, b) => a.maxDiscountPct - b.maxDiscountPct);
}

const PAYMENT_TERM_RE =
  /\b(NET[_\s-]?\d+|PREPAID|POSTPAID|COD|CASH(?:\s+ON\s+DELIVERY)?)\b/gi;

/** Detect payment terms mentioned in draft text; returns normalized tokens. */
export function extractPaymentTerms(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(PAYMENT_TERM_RE)) {
    const raw = m[1] ?? "";
    const norm = raw.toUpperCase().replace(/\s+/g, "_").replace(/-/g, "_");
    if (norm.startsWith("NET")) {
      found.add(norm.replace(/^NET_?/, "NET_").replace("NET__", "NET_"));
    } else if (norm.includes("CASH")) {
      found.add("PREPAID");
    } else {
      found.add(norm);
    }
  }
  return [...found];
}

export function findDisallowedPaymentTerms(
  draftText: string,
  policy: CrmCommercialPolicy,
): string[] {
  const allowed = new Set(policy.allowedPaymentTerms.map((t) => t.toUpperCase()));
  return extractPaymentTerms(draftText).filter((t) => !allowed.has(t));
}