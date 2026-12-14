import {
  isClosedUnpaidNightSlot,
  shouldAutoCloseLab,
  shouldAutoCloseProcedure,
  PAID_COMPLETED_STATUSES,
  PREPAID_OPEN_STATUSES,
  procedureHeroCashWhere,
  procedurePendingCashWhere,
  countsTowardBlockTotal,
} from "@/domain/ops/closed-unpaid";

const today = new Date("2026-12-10T20:00:00.000Z");

describe("closed-unpaid selection", () => {
  it("runs only at 00:30 Asia/Baku, not the backup windows", () => {
    expect(isClosedUnpaidNightSlot(0, 30)).toBe(true);
    expect(isClosedUnpaidNightSlot(0, 0)).toBe(false);
    expect(isClosedUnpaidNightSlot(2, 15)).toBe(false);
    expect(isClosedUnpaidNightSlot(2, 45)).toBe(false);
    expect(isClosedUnpaidNightSlot(3, 30)).toBe(false);
  });

  it("closes past unpaid planned, registered, and awaiting-pay extras", () => {
    for (const status of ["PENDING_PAY", "SCHEDULED", "CHECKED_IN"] as const) {
      expect(
        shouldAutoCloseProcedure(
          {
            inPackage: false,
            paidAt: null,
            amountNet: 40,
            status,
            scheduledAt: new Date("2026-12-09T08:00:00.000Z"),
          },
          today,
        ),
      ).toBe(true);
    }
  });

  it("leaves package, paid, no-show, completed, and future rows", () => {
    const base = {
      inPackage: false,
      paidAt: null as Date | null,
      amountNet: 40,
      status: "SCHEDULED",
      scheduledAt: new Date("2026-12-09T08:00:00.000Z"),
    };
    expect(shouldAutoCloseProcedure({ ...base, inPackage: true }, today)).toBe(false);
    expect(shouldAutoCloseProcedure({ ...base, paidAt: new Date() }, today)).toBe(false);
    expect(shouldAutoCloseProcedure({ ...base, status: "NO_SHOW" }, today)).toBe(false);
    expect(shouldAutoCloseProcedure({ ...base, status: "COMPLETED" }, today)).toBe(false);
    expect(shouldAutoCloseProcedure({ ...base, status: "PROPOSED" }, today)).toBe(false);
    expect(shouldAutoCloseProcedure({ ...base, status: "CLOSED_UNPAID" }, today)).toBe(false);
    expect(shouldAutoCloseProcedure({ ...base, amountNet: 0 }, today)).toBe(false);
    expect(
      shouldAutoCloseProcedure(
        { ...base, scheduledAt: new Date("2026-12-10T21:00:00.000Z") },
        today,
      ),
    ).toBe(false);
  });

  it("closes past unpaid labs and diagnostics, not package or auto-paid-on-open", () => {
    const lab = {
      inPackage: false,
      paidAt: null,
      settledAt: null,
      autoPaidStay: false,
      amountNet: 25,
      status: "ORDERED",
      createdAt: new Date("2026-12-01T06:00:00.000Z"),
    };
    expect(shouldAutoCloseLab(lab, today)).toBe(true);
    expect(shouldAutoCloseLab({ ...lab, status: "COLLECTED" }, today)).toBe(true);
    expect(shouldAutoCloseLab({ ...lab, inPackage: true }, today)).toBe(false);
    expect(shouldAutoCloseLab({ ...lab, autoPaidStay: true }, today)).toBe(false);
    expect(shouldAutoCloseLab({ ...lab, paidAt: today }, today)).toBe(false);
    expect(shouldAutoCloseLab({ ...lab, settledAt: today }, today)).toBe(false);
    expect(shouldAutoCloseLab({ ...lab, status: "IN_PROGRESS" }, today)).toBe(false);
    expect(shouldAutoCloseLab({ ...lab, status: "COMPLETED" }, today)).toBe(false);
    expect(
      shouldAutoCloseLab({ ...lab, createdAt: new Date("2026-12-11T06:00:00.000Z") }, today),
    ).toBe(false);
    expect(shouldAutoCloseLab({ ...lab, episodeOpen: false }, today)).toBe(true);
    expect(shouldAutoCloseLab({ ...lab, episodeOpen: true }, today)).toBe(false);
  });

  it("keeps procedure close independent of an open episode", () => {
    expect(
      shouldAutoCloseProcedure(
        {
          inPackage: false,
          paidAt: null,
          amountNet: 40,
          status: "SCHEDULED",
          scheduledAt: new Date("2026-12-09T08:00:00.000Z"),
        },
        today,
      ),
    ).toBe(true);
  });

  it("hero cash excludes non-cash statuses; pending is today-or-later only", () => {
    const range = { gte: new Date("2026-12-01T00:00:00.000Z"), lt: new Date("2026-12-11T00:00:00.000Z") };
    expect(procedureHeroCashWhere(range).status.in).toEqual([
      ...PAID_COMPLETED_STATUSES,
      ...PREPAID_OPEN_STATUSES,
    ]);
    expect(procedureHeroCashWhere(range).status.in).not.toContain("CANCELLED");
    expect(procedureHeroCashWhere(range).status.in).not.toContain("NO_SHOW");
    expect(procedureHeroCashWhere(range).status.in).not.toContain("CLOSED_UNPAID");
    expect(procedureHeroCashWhere(range).status.in).not.toContain("PENDING_PAY");
    expect(procedureHeroCashWhere(range).paidAt).toBe(range);
    const pending = procedurePendingCashWhere(range, today);
    expect(pending.paidAt).toBeNull();
    expect(pending.scheduledAt.gte).toBe(today);
    expect(pending.status.in).not.toContain("NO_SHOW");
    expect(pending.status.in).not.toContain("CLOSED_UNPAID");
    expect(countsTowardBlockTotal("NO_SHOW")).toBe(false);
    expect(countsTowardBlockTotal("CLOSED_UNPAID")).toBe(false);
    expect(countsTowardBlockTotal("SCHEDULED")).toBe(true);
  });
});
