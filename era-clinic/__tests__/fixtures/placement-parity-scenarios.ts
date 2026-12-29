import { parseBakuDateTime } from "@/lib/baku-day";
import type { ScanOrder } from "@/lib/procedure-slot-scan";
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

function baseOrder(overrides: Partial<ScanOrder> = {}): ScanOrder {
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
    ...overrides,
  };
}

export type PlacementParityScenario = {
  id: string;
  input: Parameters<typeof import("@/lib/procedure-slot-scan").scanProcedureSlots>[0];
};

const horizon = "2027-01-10";
const staffAllDays = (from = "2026-12-28", to = horizon) => {
  const m = new Map<string, { id: string; fullName: string; code: string }[]>();
  let ymd = from;
  while (ymd <= to) {
    m.set(`type-1|${ymd}`, [{ id: "nurse-1", fullName: "A", code: "N1" }]);
    const next = new Date(`${ymd}T12:00:00+04:00`);
    next.setUTCDate(next.getUTCDate() + 1);
    ymd = next.toISOString().slice(0, 10);
  }
  return m;
};

const staffFrom = (firstOnDuty: string) => {
  const m = new Map<string, { id: string; fullName: string; code: string }[]>();
  for (const ymd of ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]) {
    const onDuty = ymd >= firstOnDuty ? [{ id: "nurse-1", fullName: "A", code: "N1" }] : [];
    m.set(`type-1|${ymd}`, onDuty);
  }
  return m;
};

export function buildPlacementParityScenarios(): PlacementParityScenario[] {
  const out: PlacementParityScenario[] = [];
  const durations = [20, 30, 60, 120, 240, 480];
  const startHms = [
    { h: 9, m: 0 },
    { h: 12, m: 0 },
    { h: 15, m: 0 },
    { h: 16, m: 0 },
    { h: 16, m: 50 },
    { h: 18, m: 0 },
  ];
  const pinModes = [undefined, "2026-12-30"] as const;

  for (const durationMin of durations) {
    for (const hm of startHms) {
      for (const pinYmd of pinModes) {
        for (const staffKey of ["all", "late"] as const) {
          const courseYmd = "2026-12-29";
          const hmLabel = `${String(hm.h).padStart(2, "0")}${String(hm.m).padStart(2, "0")}`;
          const id = `d${durationMin}_t${hmLabel}_pin${pinYmd ?? "none"}_st${staffKey}`;
          const now = parseBakuDateTime(courseYmd, `${String(hm.h).padStart(2, "0")}:${String(hm.m).padStart(2, "0")}`);
          out.push({
            id,
            input: {
              orders: [baseOrder({ durationMin, pinYmd })],
              now,
              slotMinutes: 5,
              packageCap: 8,
              horizonEndYmd: horizon,
              closedYmds: new Set<string>(),
              staffByTypeAndYmd: staffKey === "all" ? staffAllDays() : staffFrom("2027-01-01"),
              rules: [],
              rotationRules: [],
              compatibilityRules: [],
              patientSlots: [],
              rotationContext: [],
              allocations: [],
              courseStartYmd: courseYmd,
              courseHm: { hour: hm.h, minute: hm.m },
            },
          });
        }
      }
    }
  }
  return out;
}