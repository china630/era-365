/**
 * @jest-environment node
 */
import { parseBakuDateTime } from "@/lib/baku-day";
import {
  badgeKindForEntitlement,
  clampPaidVisitValidityDays,
  entitlementCoversFollowUp,
  isPaidDoctorVisitServiceCode,
  paidVisitValidUntilYmd,
  visitEarnsDoctorBonus,
} from "@/domain/visit/paid-visit-entitlement";

describe("paid visit entitlement helpers", () => {
  it("accepts VISIT-* codes except sanatorium intake", () => {
    expect(isPaidDoctorVisitServiceCode("VISIT-GP")).toBe(true);
    expect(isPaidDoctorVisitServiceCode("visit-cardio")).toBe(true);
    expect(isPaidDoctorVisitServiceCode("VISIT-SANATORIUM-INTAKE")).toBe(false);
    expect(isPaidDoctorVisitServiceCode("LAB-CBC")).toBe(false);
  });

  it("clamps validity days to 1–365 with default 30", () => {
    expect(clampPaidVisitValidityDays(undefined)).toBe(30);
    expect(clampPaidVisitValidityDays(0)).toBe(1);
    expect(clampPaidVisitValidityDays(400)).toBe(365);
    expect(clampPaidVisitValidityDays(30)).toBe(30);
  });

  it("counts the Asia/Baku payment day plus 30 calendar days", () => {
    const paidAt = parseBakuDateTime("2026-12-01", "18:40");
    expect(paidVisitValidUntilYmd(paidAt, 30)).toBe("2026-12-31");
  });

  it("covers an unlimited window through validUntil and a single window only once", () => {
    const validUntil = parseBakuDateTime("2026-12-31", "23:59");
    const asOf = parseBakuDateTime("2026-12-31", "09:00");
    expect(
      entitlementCoversFollowUp({
        status: "ACTIVE",
        mode: "UNLIMITED_WINDOW",
        usedVisitsCount: 4,
        validUntil,
        asOf,
      }),
    ).toBe(true);
    expect(
      entitlementCoversFollowUp({
        status: "ACTIVE",
        mode: "SINGLE_VISIT_WINDOW",
        usedVisitsCount: 0,
        validUntil,
        asOf,
      }),
    ).toBe(true);
    expect(
      entitlementCoversFollowUp({
        status: "ACTIVE",
        mode: "SINGLE_VISIT_WINDOW",
        usedVisitsCount: 1,
        validUntil,
        asOf,
      }),
    ).toBe(false);
    expect(
      entitlementCoversFollowUp({
        status: "ACTIVE",
        mode: "UNLIMITED_WINDOW",
        usedVisitsCount: 0,
        validUntil,
        asOf: parseBakuDateTime("2027-01-01", "00:10"),
      }),
    ).toBe(false);
  });

  it("marks a window expiring within 3 Baku days", () => {
    const validUntil = parseBakuDateTime("2026-12-31", "23:59");
    expect(
      badgeKindForEntitlement({
        status: "ACTIVE",
        validUntil,
        asOf: parseBakuDateTime("2026-12-20", "10:00"),
      }),
    ).toBe("ACTIVE");
    expect(
      badgeKindForEntitlement({
        status: "ACTIVE",
        validUntil,
        asOf: parseBakuDateTime("2026-12-29", "10:00"),
      }),
    ).toBe("EXPIRING");
    expect(
      badgeKindForEntitlement({
        status: "ACTIVE",
        validUntil,
        asOf: parseBakuDateTime("2027-01-01", "10:00"),
      }),
    ).toBe("EXPIRED");
  });

  it("does not award a second doctor bonus on a covered follow-up", () => {
    expect(visitEarnsDoctorBonus({ entitlementId: null })).toBe(true);
    expect(visitEarnsDoctorBonus({ entitlementId: "ent-1" })).toBe(false);
  });
});
