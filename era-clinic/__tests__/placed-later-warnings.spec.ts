import {
  compressSkippedDayReasons,
  formatPlacedLaterWarningLines,
  type PlacedLaterWarning,
} from "@/lib/placed-later-warnings";

describe("compressSkippedDayReasons", () => {
  it("merges consecutive civil days with the same reason", () => {
    expect(
      compressSkippedDayReasons([
        { ymd: "2026-12-29", reason: "no_staff" },
        { ymd: "2026-12-30", reason: "no_staff" },
        { ymd: "2026-12-31", reason: "no_staff" },
        { ymd: "2027-01-02", reason: "cabin_busy" },
      ]),
    ).toEqual([
      { date: "2026-12-29", to: "2026-12-31", reason: "no_staff" },
      { date: "2027-01-02", reason: "cabin_busy" },
    ]);
  });

  it("keeps a single day without a to field", () => {
    expect(compressSkippedDayReasons([{ ymd: "2026-12-29", reason: "closed" }])).toEqual([
      { date: "2026-12-29", reason: "closed" },
    ]);
  });
});

describe("formatPlacedLaterWarningLines", () => {
  const t = (key: string, values?: Record<string, string | number>) => {
    const map: Record<string, string> = {
      packageAssignPlacedLaterLine: "{name} → {when}. {detail}",
      packageAssignPlacedLaterWhen: "{date} {hm}",
      packageAssignPlacedLaterSkipped: "{days}: {reason}",
      packageAssignPlacedLaterDutyNoStaff: "нет сотрудника в графике дежурств",
      packageAssignPlacedLaterOutsideHours: "вне рабочих часов",
      packageAssignMissOutsideHours: "вне рабочих часов",
      packageAssignMissStaffBusy: "staff busy",
    };
    let out = map[key] ?? key;
    for (const [k, v] of Object.entries(values ?? {})) {
      out = out.replace(`{${k}}`, String(v));
    }
    return out;
  };

  it("formats duty-roster no_staff like prod copy", () => {
    const warnings: PlacedLaterWarning[] = [
      {
        code: "FITO-B",
        name: "Fito terapiya (boçka)",
        placedAt: "2027-01-01T08:05:00.000Z",
        skippedDays: [{ date: "2026-12-29", to: "2026-12-31", reason: "no_staff" }],
      },
    ];
    const lines = formatPlacedLaterWarningLines(warnings, t);
    expect(lines[0]).toContain("Fito terapiya (boçka)");
    expect(lines[0]).toContain("29.12–31.12");
    expect(lines[0]).toContain("нет сотрудника в графике дежурств");
  });

  it("formats outside_hours skipped days with dedicated copy", () => {
    const warnings: PlacedLaterWarning[] = [
      {
        code: "SVC-PARA",
        name: "Parafin",
        placedAt: "2026-12-30T09:00:00.000Z",
        skippedDays: [{ date: "2026-12-29", reason: "outside_hours" }],
      },
    ];
    const lines = formatPlacedLaterWarningLines(warnings, t);
    expect(lines[0]).toContain("вне рабочих часов");
  });
});