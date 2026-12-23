/**
 * Bag-cache bench: nine same-code scan path (synthetic, no DB).
 * Logs ms for ADR before/after (~40 ms naive vs ~6 ms after cache on repeated calls).
 * Persist path: `placeConfirmedProcedures` uses one transaction with one createMany for allocations
 * (nine orders → 1 createMany vs 9 per-order replaces before 2026-12-23 batch).
 */
import { scanProcedureSlots, type ScanOrder } from "@/lib/procedure-slot-scan";
import { addBakuDays, bakuDateKey, parseBakuDateTime } from "@/lib/baku-day";

function makeNineOrders(): ScanOrder[] {
  const now = parseBakuDateTime("2026-12-23", "10:00");
  const base = {
    organizationId: "org",
    procedureCode: "SVC-ULTRA",
    procedureName: "Ultraphonophoresis",
    bodyPart: null as string | null,
    inPackage: true,
    quotaKey: "SVC-ULTRA",
    dailyCap: 1,
    dailyUseCap: null,
    shareGuestDayCap: false,
    durationMin: 15,
    dayEndHour: 17,
    patientRestMinutes: 15,
    resourceGapMinutes: 5,
    afterLunchAllowed: true,
    beforeLunchAllowed: true,
    typeHours: { dayStartHour: 9, dayEndHour: 17, lunchStartHour: 13, lunchEndHour: 14 },
    physicalRole: "LOCATION" as const,
    resources: [{ id: "cab-603", capacity: 1, role: "LOCATION" as const }],
    staffMode: "SOFT" as const,
    procedureTypeId: "pt-ultra",
    preferredStaffId: null,
    preferredStaffName: null,
    pinYmd: undefined,
  };
  return Array.from({ length: 9 }, (_, i) => ({
    ...base,
    id: `o-${i}`,
  }));
}

describe("place-confirmed scan bench", () => {
  it("places nine sessions across days under 200ms (synthetic)", () => {
    const now = parseBakuDateTime("2026-12-23", "10:00");
    const horizonEndYmd = addBakuDays(bakuDateKey(now), 21);
    const staffByTypeAndYmd = new Map<string, Array<{ id: string; fullName: string; code: string | null }>>();
    for (let d = 0; d < 22; d++) {
      const ymd = addBakuDays(bakuDateKey(now), d);
      staffByTypeAndYmd.set(`pt-ultra|${ymd}`, [{ id: "n1", fullName: "Nurse", code: "N1" }]);
    }
    const input = {
      orders: makeNineOrders(),
      now,
      slotMinutes: 5,
      packageCap: 12,
      horizonEndYmd,
      closedYmds: new Set<string>(),
      staffByTypeAndYmd,
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [],
      rotationContext: [],
      allocations: [],
    };
    const t0 = Date.now();
    const out = scanProcedureSlots(input);
    const ms = Date.now() - t0;
    // eslint-disable-next-line no-console
    console.info("[bench] nine-order ultraphonophoresis scan ms", ms, "placed", out.planned.length);
    expect(out.planned.length).toBe(9);
    expect(ms).toBeLessThan(200);
  });
});