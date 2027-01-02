import { bakuDateKey, bakuHourMinute, parseBakuDateTime } from "@/lib/baku-day";
import { dailyCapForQuota, type EpisodeDailyCaps } from "@/domain/sanatorium/block-daily-cap";
import { transferQuotaCode } from "@/domain/sanatorium/package-assign-quota";
import {
  evaluateCandidateSlot,
  isDayInvariantPinMiss,
  pinSearchFrom,
  placementBlockReason,
  restGap,
  nextCabinGridTime,
  courseDaySearchStart,
  orderScarceSeriesFirst,
  scanProcedureSlots,
  unpinnedAttemptCap,
  bakuYmdSpanDays,
  type ScanOrder,
} from "@/lib/procedure-slot-scan";
import * as procedureSlotScan from "@/lib/procedure-slot-scan";
import type { TenantWorkHours } from "@/domain/settings/scheduling-settings";
import { buildPlacementParityScenarios } from "./fixtures/placement-parity-scenarios";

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

function order(): ScanOrder {
  return {
    id: "order-1",
    organizationId: "org",
    procedureCode: "SVC-PARA",
    procedureName: "Parafin",
    bodyPart: null,
    inPackage: true,
    durationMin: 30,
    dayEndHour: 17,
    patientRestMinutes: 15,
    resourceGapMinutes: 5,
    afterLunchAllowed: true,
    beforeLunchAllowed: true,
    typeHours: hours,
    physicalRole: "LOCATION",
    resources: [{ id: "cabin-1", capacity: 1, role: "LOCATION" }],
    staffMode: "HARD",
    procedureTypeId: "type-1",
  };
}

describe("pinSearchFrom", () => {
  it("uses the Saxla clock on the start pin day", () => {
    const now = parseBakuDateTime("2026-10-19", "11:00");
    const from = pinSearchFrom(now, "2026-10-19", 9);
    expect(from.getTime()).toBe(now.getTime());
  });

  it("opens later pin days at the type hour", () => {
    const from = pinSearchFrom(parseBakuDateTime("2026-10-19", "11:00"), "2026-10-20", 9);
    expect(bakuDateKey(from)).toBe("2026-10-20");
    expect(bakuHourMinute(from).hour).toBe(9);
  });

  it("opens pin days after course start at day open, not remembered hm", () => {
    const now = parseBakuDateTime("2026-12-23", "14:30");
    const from = pinSearchFrom(
      now,
      "2026-12-24",
      9,
      { hour: 10, minute: 30 },
      "2026-12-23",
      5,
      undefined,
      "2026-12-23",
    );
    expect(bakuDateKey(from)).toBe("2026-12-24");
    expect(bakuHourMinute(from)).toEqual({ hour: 9, minute: 0 });
  });
});

describe("scanProcedureSlots", () => {
  const now = parseBakuDateTime("2026-10-16", "09:00");

  it("seats the first free slot without scanning the database", () => {
    const result = scanProcedureSlots({
      orders: [order()],
      now,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures).toEqual([]);
    expect(result.planned).toHaveLength(1);
    expect(result.planned[0]?.staffId).toBe("nurse-1");
    expect(result.planned[0]?.resourceId).toBe("cabin-1");
  });

  it("reports no staff when nobody is on duty", () => {
    const result = scanProcedureSlots({
      orders: [order()],
      now,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map(),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
    });
    expect(result.planned).toEqual([]);
    expect(result.failures[0]?.reason).toBe("no_staff");
    expect(result.failures[0]?.procedureName).toBe("Parafin");
  });

  it("attaches skipped no_staff days when the seat lands after the search start day", () => {
    const search = parseBakuDateTime("2026-12-29", "12:30");
    const staffByTypeAndYmd = new Map<string, { id: string; fullName: string; code: string }[]>();
    for (const ymd of ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]) {
      const onDuty =
        ymd >= "2027-01-01"
          ? [{ id: "nurse-1", fullName: "A", code: "N1" }]
          : [];
      staffByTypeAndYmd.set(`type-1|${ymd}`, onDuty);
    }
    const result = scanProcedureSlots({
      orders: [order()],
      now: search,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2027-01-05",
      closedYmds: new Set(),
      staffByTypeAndYmd,
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
      courseStartYmd: "2026-12-29",
      courseHm: { hour: 12, minute: 30 },
    });
    expect(result.planned).toHaveLength(1);
    expect(bakuDateKey(result.planned[0]!.slotStart)).toBe("2027-01-01");
    const skipped = result.planned[0]?.skippedDays ?? [];
    expect(skipped.map((day) => day.ymd)).toEqual(
      expect.arrayContaining(["2026-12-29", "2026-12-30", "2026-12-31"]),
    );
    expect(skipped.every((day) => day.reason === "no_staff")).toBe(true);
  });

  it("labels skipped days outside_hours when duration exceeds day close while staff is on duty", () => {
    const lateOrder = { ...order(), durationMin: 20 };
    const search = parseBakuDateTime("2026-12-29", "16:50");
    const staffByTypeAndYmd = new Map<string, { id: string; fullName: string; code: string }[]>();
    for (const ymd of ["2026-12-29", "2026-12-30"]) {
      staffByTypeAndYmd.set(`type-1|${ymd}`, [{ id: "nurse-1", fullName: "A", code: "N1" }]);
    }
    const result = scanProcedureSlots({
      orders: [lateOrder],
      now: search,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2027-01-05",
      closedYmds: new Set(),
      staffByTypeAndYmd,
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
      courseStartYmd: "2026-12-29",
      courseHm: { hour: 16, minute: 50 },
    });
    expect(result.planned).toHaveLength(1);
    expect(bakuDateKey(result.planned[0]!.slotStart)).toBe("2026-12-30");
    const skipped = result.planned[0]?.skippedDays ?? [];
    expect(skipped.some((day) => day.ymd === "2026-12-29" && day.reason === "outside_hours")).toBe(true);
  });

  it("labels search days outside_hours when Saxla starts after civil close", () => {
    const search = parseBakuDateTime("2026-12-29", "18:00");
    const staffByTypeAndYmd = new Map<string, { id: string; fullName: string; code: string }[]>();
    for (const ymd of ["2026-12-29", "2026-12-30"]) {
      staffByTypeAndYmd.set(`type-1|${ymd}`, [{ id: "nurse-1", fullName: "A", code: "N1" }]);
    }
    const result = scanProcedureSlots({
      orders: [order()],
      now: search,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2027-01-05",
      closedYmds: new Set(),
      staffByTypeAndYmd,
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
      courseStartYmd: "2026-12-29",
      courseHm: { hour: 18, minute: 0 },
    });
    expect(result.planned).toHaveLength(1);
    expect(bakuDateKey(result.planned[0]!.slotStart)).toBe("2026-12-30");
    const skipped = result.planned[0]?.skippedDays ?? [];
    expect(skipped.some((day) => day.ymd === "2026-12-29" && day.reason === "outside_hours")).toBe(true);
  });

  it("does not recompute free windows when a later-day seat succeeds", () => {
    const search = parseBakuDateTime("2026-12-29", "12:30");
    const staffByTypeAndYmd = new Map<string, { id: string; fullName: string; code: string }[]>();
    for (const ymd of ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]) {
      const onDuty =
        ymd >= "2027-01-01"
          ? [{ id: "nurse-1", fullName: "A", code: "N1" }]
          : [];
      staffByTypeAndYmd.set(`type-1|${ymd}`, onDuty);
    }
    const attachSpy = jest.spyOn(procedureSlotScan, "attachFreeWindows");
    const result = scanProcedureSlots({
      orders: [order()],
      now: search,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2027-01-05",
      closedYmds: new Set(),
      staffByTypeAndYmd,
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
      courseStartYmd: "2026-12-29",
      courseHm: { hour: 12, minute: 30 },
    });
    attachSpy.mockRestore();
    expect(result.planned).toHaveLength(1);
    expect(attachSpy).not.toHaveBeenCalled();
  });

  it("does not place an 8-hour procedure that would end after civil close (midnight wrap)", () => {
    const scenario = buildPlacementParityScenarios().find((s) => s.id === "d480_t1600_pinnone_stall");
    expect(scenario).toBeDefined();
    const result = scanProcedureSlots(scenario!.input);
    expect(result.planned).toEqual([]);
  });

  it("reports no open day when the stay has already ended", () => {
    const result = scanProcedureSlots({
      orders: [order()],
      now,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-16",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map(),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures[0]?.reason).toBe("no_slot");
  });

  it("starts on the next 5-minute mark, not the raw minute", () => {
    const result = scanProcedureSlots({
      orders: [order()],
      now: parseBakuDateTime("2026-10-16", "09:36"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
    });
    expect(result.planned[0]?.slotStart.getTime()).toBe(
      parseBakuDateTime("2026-10-16", "09:40").getTime(),
    );
  });

  it("refuses a same-minute start even when rest after is zero", () => {
    const second = { ...order(), id: "order-2", procedureCode: "SVC-BATH", procedureName: "Naftalan" };
    const result = scanProcedureSlots({
      orders: [second],
      now,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-PARA",
          start: parseBakuDateTime("2026-10-16", "09:00"),
          end: parseBakuDateTime("2026-10-16", "09:20"),
          patientRestMinutes: 0,
          inPackage: true,
          countsForRest: true,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.planned[0]?.slotStart.getTime()).toBe(
      parseBakuDateTime("2026-10-16", "09:20").getTime(),
    );
  });

  it("keeps a pinned order on that day behind an existing guest slot", () => {
    const bath = {
      ...order(),
      id: "bath-1",
      procedureCode: "SVC-NAFTALAN",
      procedureName: "Naftalan",
      pinYmd: "2026-10-16",
      patientRestMinutes: 40,
    };
    const result = scanProcedureSlots({
      orders: [bath],
      now,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-PARA",
          start: parseBakuDateTime("2026-10-16", "09:00"),
          end: parseBakuDateTime("2026-10-16", "09:20"),
          patientRestMinutes: 15,
          inPackage: true,
          countsForRest: true,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures).toEqual([]);
    expect(result.planned[0]?.slotStart.getTime()).toBe(
      parseBakuDateTime("2026-10-16", "09:35").getTime(),
    );
  });

  it("skips a closed Sunday and seats the next open day", () => {
    const result = scanProcedureSlots({
      orders: [order()],
      now: parseBakuDateTime("2026-10-18", "09:00"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-21",
      closedYmds: new Set(["2026-10-18"]),
      staffByTypeAndYmd: new Map([
        ["type-1|2026-10-18", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
        ["type-1|2026-10-19", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures).toEqual([]);
    expect(result.planned[0]?.slotStart.getTime()).toBe(
      parseBakuDateTime("2026-10-19", "08:00").getTime(),
    );
  });
});

describe("evaluateCandidateSlot", () => {
  const slot = {
    order: order(),
    slotStart: parseBakuDateTime("2026-10-16", "10:00"),
    slotEnd: parseBakuDateTime("2026-10-16", "10:30"),
    packageCap: 3,
    closedYmds: new Set<string>(),
    staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
    rules: [],
    rotationRules: [],
    compatibilityRules: [],
    patientSlots: [],
    rotationContext: [],
    allocations: [],
  };

  it("reports a guest overlap as patient_rest, not a procedure rule", () => {
    const verdict = evaluateCandidateSlot({
      ...slot,
      patientSlots: [
        {
          code: "SVC-OTHER",
          start: parseBakuDateTime("2026-10-16", "09:45"),
          end: parseBakuDateTime("2026-10-16", "10:15"),
          patientRestMinutes: 0,
          inPackage: true,
          countsForRest: true,
        },
      ],
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("patient_rest");
  });

  it("accepts a free open-day minute", () => {
    const verdict = evaluateCandidateSlot(slot);
    expect(verdict.ok).toBe(true);
    if (verdict.ok) expect(verdict.staff.id).toBe("nurse-1");
  });

  it("refuses a closed day without snapping", () => {
    const verdict = evaluateCandidateSlot({
      ...slot,
      slotStart: parseBakuDateTime("2026-10-18", "10:00"),
      slotEnd: parseBakuDateTime("2026-10-18", "10:30"),
      closedYmds: new Set(["2026-10-18"]),
      staffByTypeAndYmd: new Map([["type-1|2026-10-18", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("closed");
  });

  it("refuses a fourth distinct package SKU", () => {
    const verdict = evaluateCandidateSlot({
      ...slot,
      patientSlots: [
        { code: "A", start: slot.slotStart, end: slot.slotEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
        { code: "B", start: slot.slotStart, end: slot.slotEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
        { code: "C", start: slot.slotStart, end: slot.slotEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
      ],
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("day_full");
  });

  it("does not apply the package cap to a paid extra", () => {
    const verdict = evaluateCandidateSlot({
      ...slot,
      order: { ...order(), inPackage: false },
      patientSlots: [
        { code: "A", start: slot.slotStart, end: slot.slotEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
        { code: "B", start: slot.slotStart, end: slot.slotEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
        { code: "C", start: slot.slotStart, end: slot.slotEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
      ],
    });
    expect(verdict.ok).toBe(true);
  });

  it("seats only the duty home cabin for a posted person", () => {
    const dual = {
      ...order(),
      resources: [
        { id: "cabin-1", capacity: 1, role: "LOCATION" as const },
        { id: "cabin-2", capacity: 1, role: "LOCATION" as const },
      ],
    };
    const verdict = evaluateCandidateSlot({
      ...slot,
      order: dual,
      staffByTypeAndYmd: new Map([
        [
          "type-1|2026-10-16",
          [{ id: "nurse-1", fullName: "A", code: "N1", homeResourceId: "cabin-2" }],
        ],
      ]),
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cabin-1",
          practitionerId: null,
          startsAt: slot.slotStart,
          endsAt: slot.slotEnd,
          procedureOrderId: "other",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.staff.id).toBe("nurse-1");
      expect(verdict.resource.id).toBe("cabin-2");
    }
  });

  it("skips a person whose home cabin is busy and takes the next free pair", () => {
    const dual = {
      ...order(),
      resources: [
        { id: "cabin-1", capacity: 1, role: "LOCATION" as const },
        { id: "cabin-2", capacity: 1, role: "LOCATION" as const },
      ],
    };
    const verdict = evaluateCandidateSlot({
      ...slot,
      order: dual,
      staffByTypeAndYmd: new Map([
        [
          "type-1|2026-10-16",
          [
            { id: "nurse-1", fullName: "A", code: "N1", homeResourceId: "cabin-1" },
            { id: "nurse-2", fullName: "B", code: "N2", homeResourceId: "cabin-2" },
          ],
        ],
      ]),
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cabin-1",
          practitionerId: null,
          startsAt: slot.slotStart,
          endsAt: slot.slotEnd,
          procedureOrderId: "other",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.staff.id).toBe("nurse-2");
      expect(verdict.resource.id).toBe("cabin-2");
    }
  });

  it("preferred staff with a home never seats on a foreign cabin", () => {
    const dual = {
      ...order(),
      preferredStaffId: "nurse-1",
      resources: [
        { id: "cabin-1", capacity: 1, role: "LOCATION" as const },
        { id: "cabin-2", capacity: 1, role: "LOCATION" as const },
      ],
    };
    const verdict = evaluateCandidateSlot({
      ...slot,
      order: dual,
      staffByTypeAndYmd: new Map([
        [
          "type-1|2026-10-16",
          [
            { id: "nurse-1", fullName: "A", code: "N1", homeResourceId: "cabin-1" },
            { id: "nurse-2", fullName: "B", code: "N2", homeResourceId: "cabin-2" },
          ],
        ],
      ]),
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cabin-1",
          practitionerId: null,
          startsAt: slot.slotStart,
          endsAt: slot.slotEnd,
          procedureOrderId: "other",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("cabin_busy");
  });

  it("does not seat a person without home onto another post's exclusive cabin", () => {
    const dual = {
      ...order(),
      resources: [
        { id: "cabin-1", capacity: 1, role: "LOCATION" as const },
        { id: "cabin-2", capacity: 1, role: "LOCATION" as const },
      ],
    };
    const verdict = evaluateCandidateSlot({
      ...slot,
      order: dual,
      staffByTypeAndYmd: new Map([
        [
          "type-1|2026-10-16",
          [
            { id: "nurse-1", fullName: "A", code: "N1", homeResourceId: "cabin-1" },
            { id: "float", fullName: "F", code: "F1" },
          ],
        ],
      ]),
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cabin-1",
          practitionerId: null,
          startsAt: slot.slotStart,
          endsAt: slot.slotEnd,
          procedureOrderId: "other",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(verdict.ok).toBe(true);
    if (verdict.ok) {
      expect(verdict.staff.id).toBe("float");
      expect(verdict.resource.id).toBe("cabin-2");
    }
  });

  it("reports day_full, not no_staff, when the package day is already full", () => {
    const bath = {
      ...order(),
      id: "bath-cap",
      procedureCode: "SVC-NAFTALAN",
      procedureName: "Naftalan",
      pinYmd: "2026-10-16",
    };
    const dayStart = parseBakuDateTime("2026-10-16", "09:00");
    const dayEnd = parseBakuDateTime("2026-10-16", "09:20");
    const result = scanProcedureSlots({
      orders: [bath],
      now: dayStart,
      slotMinutes: 5,
      packageCap: 3,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        { code: "A", start: dayStart, end: dayEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
        { code: "B", start: dayStart, end: dayEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
        { code: "C", start: dayStart, end: dayEnd, patientRestMinutes: 0, inPackage: true, countsForRest: false },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.planned).toEqual([]);
    expect(result.failures[0]?.reason).toBe("day_full");
    expect(result.failures[0]?.ymd).toBe("2026-10-16");
    expect(result.failures[0]?.counts?.day_full).toBe(1);
    expect(result.failures[0]?.attempts).toBe(1);
  });

  it("bug 501 keeps a separate verdict for every checked day", () => {
    const probe = {
      ...order(),
      id: "miss-501",
      patientRestMinutes: 0,
      durationMin: 20,
    };
    const sameDay = "2026-10-16";
    const closedDay = "2026-10-17";
    const busyDay = "2026-10-18";
    const result = scanProcedureSlots({
      orders: [probe],
      now: parseBakuDateTime(sameDay, "09:00"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-19",
      closedYmds: new Set([closedDay]),
      staffByTypeAndYmd: new Map([
        [`type-1|${sameDay}`, [{ id: "nurse-1", fullName: "A", code: "N1" }]],
        [`type-1|${busyDay}`, [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: probe.procedureCode,
          start: parseBakuDateTime(sameDay, "09:00"),
          end: parseBakuDateTime(sameDay, "09:20"),
          patientRestMinutes: 0,
          inPackage: true,
          countsForRest: true,
          occupiesSameDay: true,
        },
      ],
      rotationContext: [],
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cabin-1",
          practitionerId: null,
          startsAt: parseBakuDateTime(busyDay, "08:00"),
          endsAt: parseBakuDateTime(busyDay, "17:00"),
          procedureOrderId: "busy",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(result.planned).toEqual([]);
    const days = result.failures[0]?.days ?? [];
    expect(days.map((day) => ({ ymd: day.ymd, reason: day.reason }))).toEqual([
      { ymd: sameDay, reason: "same_day" },
      { ymd: closedDay, reason: "closed" },
      { ymd: busyDay, reason: "cabin_busy" },
    ]);
    const busyVerdict = days.find((day) => day.ymd === busyDay);
    expect(busyVerdict?.staffFree?.length).toBeGreaterThan(0);
    expect(result.failures[0]?.ymd).not.toBe(sameDay);
  });

  it("puts block, limit, and seated codes on a day_full verdict", () => {
    const probe = {
      ...order(),
      id: "cap-detail",
      procedureCode: "SVC-NEW",
      procedureName: "New",
      patientRestMinutes: 0,
      durationMin: 20,
      quotaKey: "BATH",
      dailyCap: 1,
      pinYmd: "2026-10-16",
    };
    const result = scanProcedureSlots({
      orders: [probe],
      now: parseBakuDateTime("2026-10-16", "09:00"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([
        ["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-OLD",
          start: parseBakuDateTime("2026-10-16", "09:00"),
          end: parseBakuDateTime("2026-10-16", "09:20"),
          patientRestMinutes: 0,
          inPackage: true,
          countsForRest: true,
          occupiesSameDay: true,
          quotaKey: "BATH",
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    const day = result.failures[0]?.days?.[0];
    expect(day).toMatchObject({
      ymd: "2026-10-16",
      reason: "day_full",
      block: "BATH",
      limit: 1,
      used: 1,
      codes: ["SVC-OLD"],
    });
    expect(day && "windows" in day).toBe(false);
  });

  it("does not treat an unseated PROPOSED hold as same_day", () => {
    const start = parseBakuDateTime("2026-10-16", "10:00");
    const hold = {
      code: "SVC-PARA",
      start: parseBakuDateTime("2026-10-16", "09:00"),
      end: parseBakuDateTime("2026-10-16", "09:20"),
      patientRestMinutes: 0,
      inPackage: true,
      countsForRest: false,
      occupiesSameDay: false,
    };
    const base = {
      order: { ...order(), patientRestMinutes: 0 },
      slotStart: start,
      slotEnd: parseBakuDateTime("2026-10-16", "10:30"),
      packageCap: 8,
      closedYmds: new Set<string>(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      rotationContext: [],
      allocations: [],
    };
    const held = evaluateCandidateSlot({ ...base, patientSlots: [hold] });
    expect(held.ok).toBe(true);
    const seated = evaluateCandidateSlot({
      ...base,
      patientSlots: [{ ...hold, countsForRest: true, occupiesSameDay: true }],
    });
    expect(seated.ok).toBe(false);
    if (!seated.ok) expect(seated.reason).toBe("same_day");
  });

  it("pin same_day fails in one attempt without walking the grid", () => {
    const bath = {
      ...order(),
      id: "bath-same",
      procedureCode: "SVC-NAFTALAN",
      procedureName: "Naftalan",
      pinYmd: "2026-10-16",
    };
    const dayStart = parseBakuDateTime("2026-10-16", "09:00");
    const dayEnd = parseBakuDateTime("2026-10-16", "09:20");
    const result = scanProcedureSlots({
      orders: [bath],
      now: dayStart,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-NAFTALAN",
          start: dayStart,
          end: dayEnd,
          patientRestMinutes: 0,
          inPackage: true,
          countsForRest: true,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.planned).toEqual([]);
    expect(result.failures[0]?.reason).toBe("same_day");
    expect(result.failures[0]?.counts?.same_day).toBe(1);
    expect(result.failures[0]?.attempts).toBe(1);
  });

  it("pin cabin_busy jumps then misses without a full 5-minute walk", () => {
    const bath = {
      ...order(),
      id: "bath-cabin",
      procedureCode: "SVC-NAFTALAN",
      procedureName: "Naftalan",
      pinYmd: "2026-10-16",
      durationMin: 20,
    };
    const dayStart = parseBakuDateTime("2026-10-16", "09:00");
    const result = scanProcedureSlots({
      orders: [bath],
      now: dayStart,
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cabin-1",
          practitionerId: null,
          startsAt: parseBakuDateTime("2026-10-16", "08:00"),
          endsAt: parseBakuDateTime("2026-10-16", "18:00"),
          procedureOrderId: "other-all-day",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(result.planned).toEqual([]);
    expect(result.failures[0]?.reason).toBe("cabin_busy");
    expect(result.failures[0]?.ymd).toBe("2026-10-16");
    expect(result.failures[0]?.attempts ?? 99).toBeLessThan(20);
  });

  it("pin rest/rule still steps; day-invariant abort does not fire", () => {
    const bath = {
      ...order(),
      id: "bath-rest",
      procedureCode: "SVC-OTHER",
      procedureName: "Other",
      pinYmd: "2026-10-16",
      patientRestMinutes: 30,
      durationMin: 20,
    };
    const result = scanProcedureSlots({
      orders: [bath],
      now: parseBakuDateTime("2026-10-16", "09:00"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-PARA",
          start: parseBakuDateTime("2026-10-16", "09:00"),
          end: parseBakuDateTime("2026-10-16", "09:20"),
          patientRestMinutes: 40,
          inPackage: true,
          countsForRest: true,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures).toEqual([]);
    expect(result.planned).toHaveLength(1);
    expect(result.planned[0]!.slotStart.getTime()).toBeGreaterThanOrEqual(
      parseBakuDateTime("2026-10-16", "10:00").getTime(),
    );
  });

  it("reports no staff when the duty line is empty", () => {
    const verdict = evaluateCandidateSlot({
      ...slot,
      staffByTypeAndYmd: new Map(),
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("no_staff");
  });

  it("refuses a long procedure that would end after midnight even though clock hour wraps", () => {
    const long = { ...order(), durationMin: 480 };
    const verdict = evaluateCandidateSlot({
      ...slot,
      order: long,
      slotStart: parseBakuDateTime("2026-10-16", "16:00"),
      slotEnd: parseBakuDateTime("2026-10-17", "00:00"),
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("no_slot");
  });

  it("allows a procedure ending exactly at civil day close", () => {
    const twoHours = { ...order(), durationMin: 120 };
    const verdict = evaluateCandidateSlot({
      ...slot,
      order: twoHours,
      slotStart: parseBakuDateTime("2026-10-16", "15:00"),
      slotEnd: parseBakuDateTime("2026-10-16", "17:00"),
    });
    expect(verdict.ok).toBe(true);
  });

  it("still accepts a normal same-day slot unchanged", () => {
    const verdict = evaluateCandidateSlot(slot);
    expect(verdict.ok).toBe(true);
  });
});

describe("placementBlockReason", () => {
  const empty = {
    day_full: 0,
    same_day: 0,
    no_staff: 0,
    closed: 0,
    staff_busy: 0,
    cabin_busy: 0,
    rule: 0,
    patient_rest: 0,
    lunch: 0,
    rest_before_close: 0,
  };

  it("prefers day_full when the package cap rejected every slot", () => {
    expect(placementBlockReason(true, false, { ...empty, day_full: 12 })).toBe("day_full");
  });

  it("still reports no_staff when the duty pool was empty", () => {
    expect(placementBlockReason(true, false, empty)).toBe("no_staff");
  });

  it("prefers patient_rest over generic rule when both were scanned", () => {
    expect(
      placementBlockReason(true, true, { ...empty, rule: 40, patient_rest: 3 }),
    ).toBe("patient_rest");
  });

  it("prefers rest_before_close over rule on a short day", () => {
    expect(
      placementBlockReason(true, true, { ...empty, rule: 8, rest_before_close: 2 }),
    ).toBe("rest_before_close");
  });
});

describe("short Saturday guest rest before close", () => {
  const saturday = "2026-12-26";

  it("classifies rest past 13:00 close as rest_before_close, not rule", () => {
    const saturdayOrder: ScanOrder = {
      ...order(),
      patientRestMinutes: 15,
      durationMin: 30,
      dayEndHour: 13,
      dayWindowByYmd: new Map([[saturday, { startHour: 9, endHour: 13 }]]),
    };
    const verdict = evaluateCandidateSlot({
      order: saturdayOrder,
      slotStart: parseBakuDateTime(saturday, "12:56"),
      slotEnd: parseBakuDateTime(saturday, "12:59"),
      packageCap: 8,
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([
        [`type-1|${saturday}`, [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-OTHER",
          start: parseBakuDateTime(saturday, "12:00"),
          end: parseBakuDateTime(saturday, "12:55"),
          patientRestMinutes: 15,
          inPackage: true,
          countsForRest: true,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("rest_before_close");
  });

});

describe("isDayInvariantPinMiss", () => {
  it("flags same_day, day_full, and closed only", () => {
    expect(isDayInvariantPinMiss("same_day")).toBe(true);
    expect(isDayInvariantPinMiss("day_full")).toBe(true);
    expect(isDayInvariantPinMiss("closed")).toBe(true);
    expect(isDayInvariantPinMiss("rule")).toBe(false);
    expect(isDayInvariantPinMiss("cabin_busy")).toBe(false);
    expect(isDayInvariantPinMiss("staff_busy")).toBe(false);
  });
});

describe("unpinnedAttemptCap", () => {
  it("stays at or below 4000 and grows with horizon", () => {
    expect(bakuYmdSpanDays("2026-10-16", "2026-10-16")).toBe(0);
    expect(bakuYmdSpanDays("2026-10-16", "2026-10-18")).toBe(2);
    const short = unpinnedAttemptCap(8, 5, "2026-10-16", "2026-10-18");
    const long = unpinnedAttemptCap(8, 5, "2026-10-16", "2026-11-16");
    expect(short).toBeGreaterThanOrEqual(64);
    expect(short).toBeLessThanOrEqual(4000);
    expect(long).toBeGreaterThan(short);
    expect(long).toBeLessThanOrEqual(4000);
  });

  it("keeps an always-busy unpinned hunt under the old 4000 ceiling", () => {
    const probe = order();
    probe.id = "busy-1";
    probe.staffMode = "HARD";
    const cap = unpinnedAttemptCap(8, 5, "2026-10-16", "2026-10-18");
    const result = scanProcedureSlots({
      orders: [probe],
      now: parseBakuDateTime("2026-10-16", "09:00"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([
        ["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
        ["type-1|2026-10-17", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
        ["type-1|2026-10-18", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [
        {
          role: "STAFF",
          resourceId: null,
          practitionerId: "nurse-1",
          startsAt: parseBakuDateTime("2026-10-16", "00:00"),
          endsAt: parseBakuDateTime("2026-10-19", "00:00"),
          procedureOrderId: "nurse-block",
          resourceGapMinutes: 0,
        },
      ],
    });
    expect(result.planned).toEqual([]);
    expect(result.failures[0]?.reason).toBe("staff_busy");
    expect(result.failures[0]?.attempts ?? 0).toBeLessThanOrEqual(cap);
    expect(result.failures[0]?.attempts ?? 0).toBeLessThan(4000);
  });

  it("marks remaining orders when the wall deadline is already past", () => {
    const first = { ...order(), id: "a" };
    const second = { ...order(), id: "b", procedureCode: "SVC-B" };
    const result = scanProcedureSlots({
      orders: [first, second],
      now: parseBakuDateTime("2026-10-16", "09:00"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-10-18",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
      deadlineMs: Date.now() - 1,
    });
    expect(result.budgetHit).toBe(true);
    expect(result.failures).toHaveLength(2);
    expect(result.failures.every((row) => row.hitAttemptCap)).toBe(true);
    expect(result.planned).toEqual([]);
  });
});

describe("restGap / OPEN day-bucket", () => {
  it("does not let an OPEN day-start stamp (countsForRest false) block a FIXED seat", () => {
    const bathStart = parseBakuDateTime("2026-11-02", "09:00");
    const bathEnd = parseBakuDateTime("2026-11-02", "09:20");
    const openStamp = parseBakuDateTime("2026-11-02", "09:00");
    const openEnd = parseBakuDateTime("2026-11-02", "09:10");
    const extraStart = parseBakuDateTime("2026-11-02", "14:00");
    const extraEnd = parseBakuDateTime("2026-11-02", "14:15");
    expect(
      restGap(
        [
          {
            code: "SVC-NAFTALAN",
            start: bathStart,
            end: bathEnd,
            patientRestMinutes: 30,
            inPackage: true,
            countsForRest: true,
          },
          {
            code: "SVC-ZERBE",
            start: openStamp,
            end: openEnd,
            patientRestMinutes: 15,
            inPackage: true,
            countsForRest: false,
          },
        ],
        extraStart,
        extraEnd,
        15,
      ),
    ).toBe(false);
  });

  it("still enforces rest against a real FIXED neighbour", () => {
    const bathEnd = parseBakuDateTime("2026-11-02", "09:20");
    expect(
      restGap(
        [
          {
            code: "SVC-NAFTALAN",
            start: parseBakuDateTime("2026-11-02", "09:00"),
            end: bathEnd,
            patientRestMinutes: 30,
            inPackage: true,
            countsForRest: true,
          },
        ],
        parseBakuDateTime("2026-11-02", "09:30"),
        parseBakuDateTime("2026-11-02", "09:45"),
        15,
      ),
    ).toBe(true);
  });

  it("ignores OPEN day-anchor (countsForRest false) for compatibility overlap", () => {
    const result = scanProcedureSlots({
      orders: [
        {
          ...order(),
          id: "bath-1",
          procedureCode: "SVC-NAFTALAN",
          procedureName: "Naftalan",
          durationMin: 20,
          patientRestMinutes: 0,
          inPackage: true,
        },
      ],
      now: parseBakuDateTime("2026-11-02", "09:00"),
      slotMinutes: 5,
      packageCap: 12,
      horizonEndYmd: "2026-11-03",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([
        ["type-1|2026-11-02", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [
        {
          procedureCodeA: "SVC-ZERBE",
          procedureCodeB: "SVC-NAFTALAN",
          ruleType: "FORBID_SAME_DAY",
          minHours: null,
        },
      ],
      patientSlots: [
        {
          code: "SVC-ZERBE",
          start: parseBakuDateTime("2026-11-02", "09:00"),
          end: parseBakuDateTime("2026-11-02", "09:10"),
          patientRestMinutes: 15,
          inPackage: true,
          countsForRest: false,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures).toEqual([]);
    expect(result.planned).toHaveLength(1);
    expect(bakuDateKey(result.planned[0]!.slotStart)).toBe("2026-11-02");
  });

  it("does not poison the day when two existing slots already overlap", () => {
    const result = scanProcedureSlots({
      orders: [
        {
          ...order(),
          id: "extra-si",
          procedureCode: "SVC-SUPER",
          procedureName: "Super Inductive",
          durationMin: 15,
          patientRestMinutes: 15,
          inPackage: false,
        },
      ],
      now: parseBakuDateTime("2026-11-02", "09:00"),
      slotMinutes: 5,
      packageCap: 12,
      horizonEndYmd: "2026-11-03",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([
        ["type-1|2026-11-02", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-NAFTALAN",
          start: parseBakuDateTime("2026-11-02", "09:00"),
          end: parseBakuDateTime("2026-11-02", "09:20"),
          patientRestMinutes: 30,
          inPackage: true,
          countsForRest: true,
        },
        {
          code: "SVC-ZERBE",
          start: parseBakuDateTime("2026-11-02", "09:00"),
          end: parseBakuDateTime("2026-11-02", "09:10"),
          patientRestMinutes: 15,
          inPackage: true,
          countsForRest: true,
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(result.failures).toEqual([]);
    expect(result.planned).toHaveLength(1);
    expect(bakuDateKey(result.planned[0]!.slotStart)).toBe("2026-11-02");
    expect(result.planned[0]!.slotStart.getTime()).toBeGreaterThanOrEqual(
      parseBakuDateTime("2026-11-02", "09:50").getTime(),
    );
  });

  it("jumps to the earlier cabin on the 5-minute grid, using that session's gap", () => {
    const probe = order();
    probe.durationMin = 10;
    probe.resources = [
      { id: "cab-a", capacity: 1, role: "LOCATION" },
      { id: "cab-b", capacity: 1, role: "LOCATION" },
    ];
    const at = nextCabinGridTime(
      probe,
      parseBakuDateTime("2026-11-02", "10:00"),
      [
        {
          role: "LOCATION",
          resourceId: "cab-a",
          practitionerId: null,
          startsAt: parseBakuDateTime("2026-11-02", "09:30"),
          endsAt: parseBakuDateTime("2026-11-02", "10:33"),
          procedureOrderId: "other-a",
          resourceGapMinutes: 0,
        },
        {
          role: "LOCATION",
          resourceId: "cab-b",
          practitionerId: null,
          startsAt: parseBakuDateTime("2026-11-02", "09:30"),
          endsAt: parseBakuDateTime("2026-11-02", "10:33"),
          procedureOrderId: "other-b",
          resourceGapMinutes: 5,
        },
      ],
      5,
    );
    expect(bakuHourMinute(at!).hour).toBe(10);
    expect(bakuHourMinute(at!).minute).toBe(35);
  });
});

describe("orderScarceSeriesFirst", () => {
  it("seats the tighter cabin series first and leaves a pinned day in place", () => {
    const tight = order();
    tight.id = "tight-1";
    tight.procedureCode = "PHONO";
    tight.resources = [{ id: "cab-tight", capacity: 1, role: "LOCATION" }];
    const tightLater = { ...tight, id: "tight-2" };
    const loose = order();
    loose.id = "loose-1";
    loose.procedureCode = "MUD";
    loose.resources = [{ id: "cab-loose", capacity: 1, role: "LOCATION" }];
    const pinned = order();
    pinned.id = "pinned-1";
    pinned.procedureCode = "MUD";
    pinned.pinYmd = "2026-11-12";
    pinned.resources = [{ id: "cab-loose", capacity: 1, role: "LOCATION" }];

    const ordered = orderScarceSeriesFirst([loose, pinned, tight, tightLater], {
      now: parseBakuDateTime("2026-11-11", "08:00"),
      slotMinutes: 30,
      horizonEndYmd: "2026-11-13",
      closedYmds: new Set(),
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cab-tight",
          practitionerId: null,
          startsAt: parseBakuDateTime("2026-11-11", "08:00"),
          endsAt: parseBakuDateTime("2026-11-11", "16:00"),
          procedureOrderId: "busy",
          resourceGapMinutes: 0,
        },
        {
          role: "LOCATION",
          resourceId: "cab-tight",
          practitionerId: null,
          startsAt: parseBakuDateTime("2026-11-12", "08:00"),
          endsAt: parseBakuDateTime("2026-11-12", "16:00"),
          procedureOrderId: "busy-2",
          resourceGapMinutes: 0,
        },
      ],
    });

    expect(ordered.map((row) => row.id)).toEqual(["tight-1", "pinned-1", "tight-2", "loose-1"]);
  });
});

describe("paraffin substitute daily cap", () => {
  const loaded: EpisodeDailyCaps = {
    caps: new Map([
      ["PARAFFIN", 1],
      ["FIZIO", 2],
    ]),
    useCaps: new Map([
      ["PARAFFIN", 1],
      ["FIZIO", null],
    ]),
    blocksByProcedure: new Map([
      ["SVC-LIMFODRENAJ", ["FIZIO"]],
      ["SVC-OZONTERAPIYA", ["FIZIO"]],
    ]),
  };
  const start = parseBakuDateTime("2026-10-16", "10:00");
  const end = parseBakuDateTime("2026-10-16", "10:20");

  function xferOrder(sku: string): ScanOrder {
    const cap = dailyCapForQuota(loaded, transferQuotaCode("PARAFFIN", sku), sku);
    return {
      ...order(),
      id: sku,
      procedureCode: sku,
      procedureName: sku,
      patientRestMinutes: 0,
      quotaKey: cap.quotaKey,
      dailyCap: cap.dailyCap,
      dailyUseCap: cap.dailyUseCap,
    };
  }

  function seated(code: string, quotaKey: string) {
    return {
      code,
      start: parseBakuDateTime("2026-10-16", "09:00"),
      end: parseBakuDateTime("2026-10-16", "09:20"),
      patientRestMinutes: 0,
      inPackage: true,
      countsForRest: true,
      quotaKey,
    };
  }

  function judge(candidate: ScanOrder, patientSlots: ReturnType<typeof seated>[]) {
    return evaluateCandidateSlot({
      order: candidate,
      slotStart: start,
      slotEnd: end,
      packageCap: 1,
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([
        ["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots,
      rotationContext: [],
      allocations: [],
    });
  }

  it("bug 609: refuses limfodrenaj when the replaced paraffin block is full", () => {
    const ozone = xferOrder("SVC-OZONTERAPIYA");
    const lymph = xferOrder("SVC-LIMFODRENAJ");
    expect(ozone.quotaKey).toBe("PARAFFIN");
    expect(lymph.quotaKey).toBe("PARAFFIN");
    expect(lymph.dailyCap).toBe(1);
    const verdict = judge(lymph, [seated("SVC-OZONTERAPIYA", ozone.quotaKey!)]);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("day_full");
  });

  it("bug 501: a seated paraffin is day_full for the substitute, not same_day", () => {
    const lymph = xferOrder("SVC-LIMFODRENAJ");
    const verdict = judge(lymph, [seated("SVC-PARAFFIN", "PARAFFIN")]);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("day_full");
  });

  it("does not fill the substitute from a seat on its own block", () => {
    const lymph = xferOrder("SVC-LIMFODRENAJ");
    const verdict = judge(lymph, [seated("SVC-MASAJ", "FIZIO")]);
    expect(verdict.ok).toBe(true);
  });

  it("refuses a second ozonterapiya the same day", () => {
    const verdict = judge(xferOrder("SVC-OZONTERAPIYA"), [seated("SVC-OZONTERAPIYA", "FIZIO")]);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("same_day");
  });
});

describe("courseDaySearchStart", () => {
  const satWin = { startHour: 9, endHour: 13 };
  const startYmd = "2026-12-23";
  const todayYmd = "2026-12-23";

  it("applies remembered hm only on the course start day", () => {
    const now = parseBakuDateTime(todayYmd, "10:30");
    const win = { startHour: 9, endHour: 17 };
    const first = courseDaySearchStart(startYmd, startYmd, todayYmd, now, win, { hour: 10, minute: 30 }, 30);
    expect(bakuHourMinute(first)).toEqual({ hour: 10, minute: 30 });
    const later = courseDaySearchStart("2026-12-24", startYmd, todayYmd, now, win, { hour: 10, minute: 30 }, 30);
    expect(bakuHourMinute(later)).toEqual({ hour: 9, minute: 0 });
  });

  it("does not start before opening on start day", () => {
    const now = parseBakuDateTime(startYmd, "10:30");
    const win = { startHour: 9, endHour: 17 };
    const hm = courseDaySearchStart(startYmd, startYmd, todayYmd, now, win, { hour: 8, minute: 0 }, 30);
    expect(bakuHourMinute(hm)).toEqual({ hour: 10, minute: 30 });
  });

  it("opens later short Saturdays at 09:00 regardless of remembered hm", () => {
    const now = parseBakuDateTime("2026-12-24", "12:49");
    const sat = "2026-12-26";
    for (const remembered of [
      { hour: 13, minute: 0 },
      { hour: 14, minute: 30 },
      { hour: 16, minute: 0 },
    ]) {
      const hm = courseDaySearchStart(sat, "2026-12-24", "2026-12-24", now, satWin, remembered, 5);
      expect(bakuHourMinute(hm)).toEqual({ hour: 9, minute: 0 });
    }
  });

  it("on start day when hm is at short-day close but now is before close, starts from now", () => {
    const now = parseBakuDateTime("2026-12-26", "12:49");
    const hm = courseDaySearchStart(
      "2026-12-26",
      "2026-12-26",
      "2026-12-26",
      now,
      satWin,
      { hour: 13, minute: 0 },
      5,
    );
    expect(bakuHourMinute(hm)).toEqual({ hour: 12, minute: 50 });
  });

  it("on start day when hm is at close and now is after close, cursor is at civil close", () => {
    const now = parseBakuDateTime("2026-12-26", "13:05");
    const hm = courseDaySearchStart(
      "2026-12-26",
      "2026-12-26",
      "2026-12-26",
      now,
      satWin,
      { hour: 13, minute: 0 },
      5,
    );
    expect(bakuHourMinute(hm)).toEqual({ hour: 13, minute: 0 });
  });
});

describe("remembered course time at short-day close (SIS regression)", () => {
  const saturday = "2027-01-02";
  const sunday = "2027-01-03";
  const monday = "2027-01-04";

  function sisOrder(): ScanOrder {
    return {
      ...order(),
      id: "sis-extra",
      procedureCode: "SVC-SIS",
      procedureName: "Super Inductive System",
      inPackage: false,
      durationMin: 15,
      patientRestMinutes: 0,
      staffMode: "SOFT",
      resources: [{ id: "cabin-23", capacity: 1, role: "LOCATION" }],
    };
  }

  function dayWindows(): Map<string, { startHour: number; endHour: number }> {
    return new Map([
      [saturday, { startHour: 9, endHour: 13 }],
      [sunday, { startHour: 9, endHour: 17 }],
      [monday, { startHour: 9, endHour: 17 }],
      ["2027-01-05", { startHour: 9, endHour: 17 }],
      ["2027-01-06", { startHour: 9, endHour: 17 }],
    ]);
  }

  it("seats today when remembered hm equals Saturday close and guest is free before close", () => {
    const probe = sisOrder();
    probe.dayWindowByYmd = dayWindows();
    probe.dayEndHour = 13;
    const staff = [{ id: "nurse-1", fullName: "A", code: "N1" }];
    const staffByTypeAndYmd = new Map<string, typeof staff>();
    for (const ymd of [saturday, sunday, monday, "2027-01-05", "2027-01-06"]) {
      staffByTypeAndYmd.set(`type-1|${ymd}`, staff);
    }
    const result = scanProcedureSlots({
      orders: [probe],
      now: parseBakuDateTime(saturday, "10:52"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2027-01-07",
      closedYmds: new Set([sunday]),
      noonCheckoutYmd: "2027-01-06",
      staffByTypeAndYmd,
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-SIS",
          start: parseBakuDateTime(monday, "16:30"),
          end: parseBakuDateTime(monday, "16:45"),
          patientRestMinutes: 0,
          inPackage: false,
          countsForRest: true,
        },
        {
          code: "SVC-SIS",
          start: parseBakuDateTime("2027-01-05", "16:30"),
          end: parseBakuDateTime("2027-01-05", "16:45"),
          patientRestMinutes: 0,
          inPackage: false,
          countsForRest: true,
        },
      ],
      rotationContext: [],
      allocations: [
        {
          role: "LOCATION",
          resourceId: "cabin-23",
          practitionerId: null,
          startsAt: parseBakuDateTime(saturday, "09:00"),
          endsAt: parseBakuDateTime(saturday, "10:35"),
          procedureOrderId: "busy-am",
          resourceGapMinutes: 0,
        },
        {
          role: "LOCATION",
          resourceId: "cabin-23",
          practitionerId: null,
          startsAt: parseBakuDateTime(saturday, "11:05"),
          endsAt: parseBakuDateTime(saturday, "11:40"),
          procedureOrderId: "busy-mid",
          resourceGapMinutes: 0,
        },
      ],
      courseHm: { hour: 13, minute: 0 },
      courseStartYmd: saturday,
    });
    expect(result.failures).toEqual([]);
    expect(result.planned).toHaveLength(1);
    expect(bakuDateKey(result.planned[0]!.slotStart)).toBe(saturday);
    expect(result.planned[0]!.slotStart.getTime()).toBeGreaterThanOrEqual(
      parseBakuDateTime(saturday, "10:52").getTime(),
    );
    expect(bakuHourMinute(result.planned[0]!.slotEnd).hour).toBeLessThanOrEqual(13);
  });

  it("still honors remembered hm inside working hours on the start day", () => {
    const probe = sisOrder();
    probe.dayWindowByYmd = dayWindows();
    const saturdayWin = { startHour: 9, endHour: 13 };
    const now = parseBakuDateTime(saturday, "09:00");
    const from = courseDaySearchStart(saturday, saturday, saturday, now, saturdayWin, { hour: 10, minute: 30 }, 5);
    expect(bakuHourMinute(from)).toEqual({ hour: 10, minute: 30 });
  });

  it("after Saturday close, search moves to the next working day", () => {
    const probe = sisOrder();
    probe.dayWindowByYmd = dayWindows();
    probe.dayEndHour = 13;
    const staff = [{ id: "nurse-1", fullName: "A", code: "N1" }];
    const result = scanProcedureSlots({
      orders: [probe],
      now: parseBakuDateTime(saturday, "13:10"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2027-01-07",
      closedYmds: new Set([sunday]),
      staffByTypeAndYmd: new Map([
        [`type-1|${saturday}`, staff],
        [`type-1|${monday}`, staff],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
      courseHm: { hour: 13, minute: 0 },
      courseStartYmd: saturday,
    });
    expect(result.planned).toHaveLength(1);
    expect(bakuDateKey(result.planned[0]!.slotStart)).toBe(monday);
  });
});

describe("courseStartYmd scan", () => {
  it("seats after first day from 09:00 while first day respects startHm", () => {
    const busyAfternoon: ScanPatientSlot[] = [];
    const day = "2026-12-29";
    for (const start of ["14:00", "14:30", "15:00", "15:30", "16:00", "16:30"]) {
      const slotStart = parseBakuDateTime(day, start);
      busyAfternoon.push({
        code: "OTHER",
        start: slotStart,
        end: new Date(slotStart.getTime() + 30 * 60_000),
        patientRestMinutes: 0,
        inPackage: true,
        countsForRest: true,
      });
    }
    const probe: ScanOrder = {
      ...order(),
      id: "massage-1",
      procedureCode: "MASSAGE",
      durationMin: 30,
      dayEndHour: 17,
      dayWindowByYmd: new Map([[day, { startHour: 9, endHour: 17 }]]),
    };
    const result = scanProcedureSlots({
      orders: [probe],
      now: parseBakuDateTime("2026-12-24", "12:49"),
      slotMinutes: 5,
      packageCap: 8,
      horizonEndYmd: "2026-12-30",
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([[`type-1|${day}`, [{ id: "nurse-1", fullName: "A", code: "N1" }]]]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: busyAfternoon,
      rotationContext: [],
      allocations: [],
      courseHm: { hour: 13, minute: 0 },
      courseStartYmd: "2026-12-24",
    });
    expect(result.planned).toHaveLength(1);
    expect(bakuDateKey(result.planned[0]!.slotStart)).toBe(day);
    expect(bakuHourMinute(result.planned[0]!.slotStart).hour).toBe(9);
  });
});
