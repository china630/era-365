import { getPackageAssignSnapshot } from "@/domain/sanatorium/package-assign.service";
import { prisma } from "@/lib/prisma";

/**
 * Ambulatory WALK_IN has no package / ProgramInstance by design (clinic-course-without-room ADR).
 * The extras "+" in PackageAssignModal reads snapshot.staySeatMax; 0 made the modal refuse every
 * extra client-side. No-program snapshot must count working days up to plannedEndsOn.
 */
jest.mock("@/lib/prisma", () => ({
  prisma: {
    clinicalEpisode: { findUnique: jest.fn() },
    procedureOrder: { findMany: jest.fn().mockResolvedValue([]) },
    tenant: { findFirst: jest.fn().mockResolvedValue({ packageAssignSeatingBudgetMs: 60_000 }) },
  },
}));

jest.mock("@/domain/sanatorium/package-assign-seating-budget", () => ({
  resolvePackageAssignSeatingBudgetMs: jest.fn().mockResolvedValue(60_000),
}));

jest.mock("@/domain/planning/clinic-day", () => ({
  listClinicDays: jest.fn(async (from: string, to: string) => {
    const days: Array<{ ymd: string; working: boolean }> = [];
    for (let t = Date.parse(`${from}T00:00:00Z`); t < Date.parse(`${to}T00:00:00Z`); t += 86_400_000) {
      const d = new Date(t);
      days.push({ ymd: d.toISOString().slice(0, 10), working: d.getUTCDay() !== 0 });
    }
    return days;
  }),
}));

jest.mock("@/domain/sanatorium/open-program-after-therapist.service", () => ({
  tryOpenProgramAfterTherapistStage: jest.fn().mockResolvedValue({ opened: false, reason: "NO_TEMPLATE" }),
}));

const findUnique = prisma.clinicalEpisode.findUnique as unknown as jest.Mock;

function walkInEpisode(plannedEndsOn: Date | null, programCode: string | null = null) {
  return {
    id: "ep-walkin",
    status: "OPEN",
    patientOrigin: "WALK_IN",
    programCode,
    programInstance: null,
    plannedEndsOn,
    patientRef: { sex: "F" },
  };
}

describe("getPackageAssignSnapshot — WALK_IN without ProgramInstance", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date("2026-12-15T07:30:00Z"));
    findUnique.mockReset();
  });
  afterEach(() => jest.useRealTimers());

  it("NO_PROGRAM_CODE: staySeatMax counts working days to plannedEndsOn (not 0)", async () => {
    // Real case: plannedEndsOn 2026-12-29 05:00 Baku; horizon 15.12 … 28.12, Sundays closed.
    findUnique.mockResolvedValue(walkInEpisode(new Date("2026-12-29T01:00:00Z")));
    const snap = await getPackageAssignSnapshot("ep-walkin");
    expect(snap.blockReason).toBe("NO_PROGRAM_CODE");
    expect(snap.staySeatMax).toBeGreaterThan(0);
    // 15..28 Dec = 14 days, Sundays 20.12 and 27.12 closed → 12.
    expect(snap.staySeatMax).toBe(12);
  });

  it("program code set but no instance (NO_PROGRAM branch): same count, not 0", async () => {
    findUnique.mockResolvedValue(walkInEpisode(new Date("2026-12-29T01:00:00Z"), "PKG-STANDART"));
    const snap = await getPackageAssignSnapshot("ep-walkin");
    expect(snap.blockReason).not.toBeNull();
    expect(snap.blockReason).not.toBe("NO_PROGRAM_CODE");
    expect(snap.staySeatMax).toBe(12);
  });

  it("no plannedEndsOn at all stays 0 (nothing to count against)", async () => {
    findUnique.mockResolvedValue(walkInEpisode(null));
    const snap = await getPackageAssignSnapshot("ep-walkin");
    expect(snap.staySeatMax).toBe(0);
  });

  it("past plannedEndsOn stays 0", async () => {
    findUnique.mockResolvedValue(walkInEpisode(new Date("2026-12-10T01:00:00Z")));
    const snap = await getPackageAssignSnapshot("ep-walkin");
    expect(snap.staySeatMax).toBe(0);
  });
});
