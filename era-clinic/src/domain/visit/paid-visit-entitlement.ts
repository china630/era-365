/**
 * Paid doctor-visit window helpers. Calendar math is Asia/Baku civil days.
 */
import { addBakuDays, bakuDateKey, bakuDayBounds, todayBakuYmd } from "@/lib/baku-day";

export const PAID_VISIT_VALIDITY_DAYS_DEFAULT = 30;
export const PAID_VISIT_VALIDITY_DAYS_MIN = 1;
export const PAID_VISIT_VALIDITY_DAYS_MAX = 365;
export const PAID_VISIT_EXPIRING_SOON_DAYS = 3;

export type PaidVisitMode = "UNLIMITED_WINDOW" | "SINGLE_VISIT_WINDOW";
export type PaidVisitStatus = "ACTIVE" | "EXPIRED" | "REVOKED";
export type VisitContextCode = "STANDALONE" | "WITH_TREATMENT" | "ADDITIONAL_IN_COURSE";

export const VISIT_SANATORIUM_INTAKE = "VISIT-SANATORIUM-INTAKE";

export function isPaidDoctorVisitServiceCode(code: string | null | undefined): boolean {
  const value = String(code ?? "").trim().toUpperCase();
  if (!value.startsWith("VISIT-")) return false;
  return value !== VISIT_SANATORIUM_INTAKE;
}

export function clampPaidVisitValidityDays(raw: unknown): number {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return PAID_VISIT_VALIDITY_DAYS_DEFAULT;
  return Math.min(PAID_VISIT_VALIDITY_DAYS_MAX, Math.max(PAID_VISIT_VALIDITY_DAYS_MIN, n));
}

export function parsePaidVisitMode(raw: unknown): PaidVisitMode {
  return raw === "SINGLE_VISIT_WINDOW" ? "SINGLE_VISIT_WINDOW" : "UNLIMITED_WINDOW";
}

export function parseVisitContext(raw: unknown): VisitContextCode | null {
  if (raw === "STANDALONE" || raw === "WITH_TREATMENT" || raw === "ADDITIONAL_IN_COURSE") {
    return raw;
  }
  return null;
}

/** Last valid Baku calendar day = payment day + validityDays. */
export function paidVisitValidUntilYmd(paidAt: Date, validityDays: number): string {
  return addBakuDays(bakuDateKey(paidAt), clampPaidVisitValidityDays(validityDays));
}

/** Inclusive end of the last valid Baku day. */
export function paidVisitValidUntilInstant(paidAt: Date, validityDays: number): Date {
  const ymd = paidVisitValidUntilYmd(paidAt, validityDays);
  return new Date(bakuDayBounds(ymd).end.getTime() - 1);
}

export function isPaidVisitDateActive(validUntil: Date, asOf = new Date()): boolean {
  return todayBakuYmd(asOf) <= bakuDateKey(validUntil);
}

export function paidVisitDaysLeft(validUntil: Date, asOf = new Date()): number {
  const until = bakuDateKey(validUntil);
  const today = todayBakuYmd(asOf);
  if (today > until) return 0;
  const start = bakuDayBounds(today).start.getTime();
  const end = bakuDayBounds(until).start.getTime();
  return Math.round((end - start) / 86_400_000);
}

/** Covered follow-ups are settled at 0 and must not earn a second doctor bonus. */
export function visitEarnsDoctorBonus(visit: {
  entitlementId?: string | null;
}): boolean {
  return !visit.entitlementId;
}

export function entitlementCoversFollowUp(input: {
  status: PaidVisitStatus;
  mode: PaidVisitMode;
  usedVisitsCount: number;
  validUntil: Date;
  asOf?: Date;
}): boolean {
  if (input.status !== "ACTIVE") return false;
  if (!isPaidVisitDateActive(input.validUntil, input.asOf)) return false;
  if (input.mode === "SINGLE_VISIT_WINDOW" && input.usedVisitsCount > 0) return false;
  return true;
}

export type PaidVisitBadgeKind = "ACTIVE" | "EXPIRING" | "AWAITING" | "EXPIRED";

export type PaidVisitBadge = {
  kind: PaidVisitBadgeKind;
  practitionerId: string;
  doctorName: string;
  validUntilYmd: string | null;
  paidAtYmd: string | null;
  daysLeft: number | null;
  usedVisitsCount: number;
};

export function badgeKindForEntitlement(input: {
  status: PaidVisitStatus;
  validUntil: Date;
  asOf?: Date;
}): PaidVisitBadgeKind | null {
  if (input.status === "REVOKED") return null;
  if (input.status === "EXPIRED" || !isPaidVisitDateActive(input.validUntil, input.asOf)) {
    return "EXPIRED";
  }
  const daysLeft = paidVisitDaysLeft(input.validUntil, input.asOf);
  return daysLeft <= PAID_VISIT_EXPIRING_SOON_DAYS ? "EXPIRING" : "ACTIVE";
}
