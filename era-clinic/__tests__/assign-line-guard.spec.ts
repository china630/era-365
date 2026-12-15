import {
  AssignLineGuardError,
  normalizeApplyMode,
} from "../src/domain/sanatorium/assign-line-guard";

describe("normalizeApplyMode", () => {
  it("drops TOGETHER when one site is selected", () => {
    expect(normalizeApplyMode(1, "TOGETHER", false)).toBeNull();
  });

  it("drops TOGETHER when no site is selected (naftalan bath, hidden picker)", () => {
    expect(normalizeApplyMode(0, "TOGETHER", false)).toBeNull();
  });

  it("drops a stale TURN when one site is selected", () => {
    expect(normalizeApplyMode(1, "TURN", false)).toBeNull();
    expect(normalizeApplyMode(1, "TURN", true)).toBeNull();
  });

  it("still refuses an invalid value, also below two sites", () => {
    expect(() => normalizeApplyMode(1, "BOTH", false)).toThrow(AssignLineGuardError);
    try {
      normalizeApplyMode(2, "BOTH", false);
    } catch (err) {
      expect((err as AssignLineGuardError).code).toBe("SITE_APPLY_MODE");
    }
  });

  it("keeps the mode rules for two or more sites", () => {
    expect(normalizeApplyMode(2, "TURN", false)).toBe("TURN");
    expect(normalizeApplyMode(2, null, false)).toBe("TOGETHER");
    expect(() => normalizeApplyMode(2, "TURN", true)).toThrow(AssignLineGuardError);
  });
});
