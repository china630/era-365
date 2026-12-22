/**
 * @jest-environment node
 */
import { visitEarnsDoctorBonus } from "@/domain/visit/paid-visit-entitlement";

describe("doctor bonus skip for covered paid-visit windows", () => {
  it("pays bonus on the source visit and skips a covered 0 visit", () => {
    expect(visitEarnsDoctorBonus({ entitlementId: undefined })).toBe(true);
    expect(visitEarnsDoctorBonus({ entitlementId: "ent-covered" })).toBe(false);
  });
});
