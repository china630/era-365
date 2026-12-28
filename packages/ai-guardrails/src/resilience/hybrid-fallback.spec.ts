import { applyHybridFallback } from "./hybrid-fallback";

describe("layer 5 hybrid fallback", () => {
  it("allows LOW risk with degraded_check when heavy layer fails", () => {
    const res = applyHybridFallback("en", {
      riskTier: "LOW",
      deterministicBlocked: false,
      deterministicReasons: [],
      heavyFailed: true,
      heavyLayer: "llm_judge",
    });
    expect(res.decision.verdict).toBe("ALLOW");
    expect(res.decision.degraded).toBe(true);
    expect(res.escalate).toBe(false);
  });

  it("fail-closes MEDIUM/HIGH when heavy layer fails", () => {
    const res = applyHybridFallback("ru", {
      riskTier: "HIGH",
      deterministicBlocked: false,
      deterministicReasons: [],
      heavyFailed: true,
      heavyLayer: "presidio",
    });
    expect(res.decision.verdict).toBe("BLOCK");
    expect(res.escalate).toBe(true);
    expect(res.customerHoldMessage).toContain("специалиста");
  });

  it("respects deterministic block regardless of risk", () => {
    const res = applyHybridFallback("az", {
      riskTier: "LOW",
      deterministicBlocked: true,
      deterministicReasons: ["PII_IN_OUTPUT"],
      heavyFailed: false,
      heavyLayer: "none",
    });
    expect(res.decision.verdict).toBe("BLOCK");
  });
});