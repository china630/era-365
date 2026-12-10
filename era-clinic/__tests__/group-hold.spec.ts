import { parseBakuDateTime } from "@/lib/baku-day";
import {
  autoReleaseSlotKey,
  bookableCapacity,
  conflictingBookings,
  filterPublicSlots,
  holdDueForRelease,
  planGroupPlacements,
  procedureDayHeld,
  publicSlotBlocked,
  type GroupHoldView,
} from "@/domain/planning/group-hold";
import { scanProcedureSlots, type ScanOrder } from "@/lib/procedure-slot-scan";
import type { TenantWorkHours } from "@/domain/settings/scheduling-settings";

const hours: TenantWorkHours = {
  dayStartHour: 8,
  dayEndHour: 17,
  lunchStartHour: 13,
  lunchEndHour: 14,
  closedWeekdays: [0],
  saturdayEndHour: 13,
  shortenedDayStartHour: 9,
  shortenedDayEndHour: 13,
  peakModeEnabled: false,
  peakDayEndHour: 17,
};

function hold(partial: Partial<GroupHoldView> = {}): GroupHoldView {
  return {
    id: "hold-1",
    groupCode: "GRP-1",
    dateFrom: "2026-10-16",
    dateTo: "2026-10-18",
    windows: [{ startMinute: 9 * 60, endMinute: 12 * 60 }],
    scope: "ALL_PROCEDURES",
    procedureTypeIds: [],
    resourceIds: [],
    mode: "FULL_BLOCK",
    reserveCount: 0,
    autoReleaseHours: null,
    status: "ACTIVE",
    ...partial,
  };
}

function order(partial: Partial<ScanOrder> = {}): ScanOrder {
  return {
    id: "order-1",
    organizationId: "org",
    procedureCode: "SVC-PARA",
    procedureName: "Parafin",
    bodyPart: null,
    inPackage: true,
    durationMin: 30,
    dayEndHour: 17,
    patientRestMinutes: 0,
    resourceGapMinutes: 0,
    afterLunchAllowed: true,
    beforeLunchAllowed: true,
    typeHours: hours,
    physicalRole: "LOCATION",
    resources: [{ id: "cabin-1", capacity: 4, role: "LOCATION" }],
    staffMode: "HARD",
    procedureTypeId: "type-1",
    ...partial,
  };
}

const staff = new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]);

function scan(now: Date, holds: GroupHoldView[], row: ScanOrder = order()) {
  return scanProcedureSlots({
    orders: [row],
    now,
    slotMinutes: 30,
    packageCap: 8,
    horizonEndYmd: "2026-10-17",
    closedYmds: new Set(),
    staffByTypeAndYmd: staff,
    rules: [],
    rotationRules: [],
    compatibilityRules: [],
    patientSlots: [],
    rotationContext: [],
    allocations: [],
    groupHolds: holds,
  });
}

describe("group hold slot filtering", () => {
  const now = parseBakuDateTime("2026-10-16", "09:00");
  const slotStart = parseBakuDateTime("2026-10-16", "09:00");
  const slotEnd = parseBakuDateTime("2026-10-16", "09:30");

  it("reception refuses a fully held slot", () => {
    expect(
      publicSlotBlocked({
        holds: [hold()],
        slotStart,
        slotEnd,
        capacity: 1,
        now,
      }),
    ).toBe(true);
  });

  it("online availability drops held slots", () => {
    const slots = filterPublicSlots(
      [
        { scheduledAt: slotStart.toISOString(), durationMinutes: 30 },
        { scheduledAt: parseBakuDateTime("2026-10-16", "12:00").toISOString(), durationMinutes: 30 },
      ],
      [hold()],
      now,
    );
    expect(slots).toHaveLength(1);
    expect(new Date(slots[0].scheduledAt).toISOString()).toBe(
      parseBakuDateTime("2026-10-16", "12:00").toISOString(),
    );
  });

  it("autoplanner skips a full block and seats after the window", () => {
    const result = scan(now, [hold()]);
    expect(result.failures).toEqual([]);
    expect(result.planned[0]?.slotStart.toISOString()).toBe(
      parseBakuDateTime("2026-10-16", "12:00").toISOString(),
    );
  });

  it("RESERVE_N leaves only the unreserved capacity", () => {
    const cap = bookableCapacity({
      holds: [hold({ mode: "RESERVE_N", reserveCount: 2 })],
      slotStart,
      slotEnd,
      procedureTypeId: "type-1",
      resourceId: "cabin-1",
      capacity: 4,
      bookerGroupCode: null,
      now,
    });
    expect(cap).toBe(2);
    const result = scan(now, [hold({ mode: "RESERVE_N", reserveCount: 2 })]);
    expect(result.planned[0]?.slotStart.toISOString()).toBe(slotStart.toISOString());
    expect(result.planned[0]?.resourceId).toBe("cabin-1");
  });

  it("a matching group code can use the reserved seats", () => {
    const cap = bookableCapacity({
      holds: [hold({ mode: "RESERVE_N", reserveCount: 4 })],
      slotStart,
      slotEnd,
      procedureTypeId: "type-1",
      resourceId: "cabin-1",
      capacity: 4,
      bookerGroupCode: "GRP-1",
      now,
    });
    expect(cap).toBe(4);
    expect(
      bookableCapacity({
        holds: [hold({ mode: "RESERVE_N", reserveCount: 4 })],
        slotStart,
        slotEnd,
        procedureTypeId: "type-1",
        resourceId: "cabin-1",
        capacity: 4,
        bookerGroupCode: null,
        now,
      }),
    ).toBe(0);
  });

  it("auto-release opens the slot inside the cutoff", () => {
    const late = parseBakuDateTime("2026-10-16", "09:00");
    expect(holdDueForRelease(hold({ autoReleaseHours: 2 }), late)).toBe(true);
    const result = scan(late, [hold({ autoReleaseHours: 2 })]);
    expect(result.planned[0]?.slotStart.toISOString()).toBe(slotStart.toISOString());
  });

  it("lists overlapping bookings and does not move them", () => {
    const conflicts = conflictingBookings(
      [hold()],
      [
        {
          id: "appt-1",
          startsAt: slotStart,
          endsAt: slotEnd,
          procedureTypeId: "type-1",
          resourceId: "cabin-1",
          label: "Existing guest",
        },
      ],
      now,
    );
    expect(conflicts.map((row) => row.id)).toEqual(["appt-1"]);
    expect(conflicts[0]?.label).toBe("Existing guest");
  });

  it("hatches selected procedure types and leaves other rows clear", () => {
    const holds = [
      hold({ scope: "PROCEDURE_TYPES", procedureTypeIds: ["type-para"] }),
      hold({ id: "hold-all", scope: "ALL_PROCEDURES" }),
    ];
    expect(procedureDayHeld([holds[0]], "2026-10-16", "type-para")).toBe(true);
    expect(procedureDayHeld([holds[0]], "2026-10-16", "type-other")).toBe(false);
    expect(procedureDayHeld([holds[0]], "2026-10-20", "type-para")).toBe(false);
    expect(procedureDayHeld([holds[1]], "2026-10-16", "type-other")).toBe(true);
    expect(procedureDayHeld([{ ...holds[0], status: "RELEASED" }], "2026-10-16", "type-para")).toBe(
      false,
    );
  });

  it("buckets the auto-release timer on the Baku clock", () => {
    const a = autoReleaseSlotKey(parseBakuDateTime("2026-10-16", "10:07"));
    const b = autoReleaseSlotKey(parseBakuDateTime("2026-10-16", "10:09"));
    const c = autoReleaseSlotKey(parseBakuDateTime("2026-10-16", "10:10"));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("places group members into free held seats", () => {
    const plan = planGroupPlacements({
      hold: hold({ mode: "RESERVE_N", reserveCount: 1 }),
      members: [
        { key: "a", displayName: "A" },
        { key: "b", displayName: "B" },
      ],
      resources: [{ id: "cabin-1", capacity: 2 }],
      existing: [{ resourceId: "cabin-1", startsAt: slotStart, endsAt: slotEnd }],
      slotMinutes: 30,
      now,
    });
    expect(plan.placed.map((row) => row.memberKey)).toEqual(["a", "b"]);
    expect(plan.placed[0]?.startsAt.toISOString()).not.toBe(slotStart.toISOString());
    expect(plan.skipped).toEqual([]);
  });
});
