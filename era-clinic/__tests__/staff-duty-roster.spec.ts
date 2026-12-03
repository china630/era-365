import {
  inferStaffKind,
  isAbsentOnYmd,
  planRosterStaffReassignment,
  previousYearMonth,
  resolveDutyCandidates,
  staffWhenUnposted,
  yearMonthOfYmd,
} from "@/domain/staff/staff-kind";

describe("staff kind + monthly duty roster", () => {
  it("infers nurse / lab / doctor from role and specialty", () => {
    expect(inferStaffKind({ role: "NURSE" })).toBe("NURSE");
    expect(inferStaffKind({ role: "LAB_TECH" })).toBe("LAB");
    expect(inferStaffKind({ specialty: "Senior nurse", code: "NR-01" })).toBe("NURSE");
    expect(inferStaffKind({ specialty: "LAB", code: "LAB-01" })).toBe("LAB");
    expect(inferStaffKind({ specialty: "Therapist", code: "DR-01" })).toBe("DOCTOR");
  });

  it("keeps skilled staff when an approved bath line has nobody posted", () => {
    const skilled = [{ id: "bath", fullName: "Attendant", code: "B1" }];
    expect(
      staffWhenUnposted({ dutyFiltered: [], postedCount: 0, skilled }),
    ).toEqual(skilled);
    expect(
      staffWhenUnposted({
        dutyFiltered: [{ id: "posted", fullName: "Posted", code: "P1" }],
        postedCount: 1,
        skilled,
      }).map((row) => row.id),
    ).toEqual(["posted"]);
    expect(staffWhenUnposted({ dutyFiltered: [], postedCount: 1, skilled })).toEqual([]);
  });

  it("computes previous year-month across year boundary", () => {
    expect(yearMonthOfYmd("2026-08-17")).toBe("2026-08");
    expect(previousYearMonth("2026-01")).toBe("2025-12");
    expect(previousYearMonth("2026-08")).toBe("2026-07");
  });

  it("treats absence windows as inclusive date-only", () => {
    const windows = [
      { startsOn: new Date("2026-08-10T00:00:00.000Z"), endsOn: new Date("2026-08-20T00:00:00.000Z") },
    ];
    expect(isAbsentOnYmd(windows, "2026-08-10")).toBe(true);
    expect(isAbsentOnYmd(windows, "2026-08-20")).toBe(true);
    expect(isAbsentOnYmd(windows, "2026-08-21")).toBe(false);
  });

  it("does not restrict the pool when roster is draft or missing", () => {
    const skilled = [
      { id: "n1", fullName: "Amina", code: "NR-01" },
      { id: "n2", fullName: "Maya", code: "NR-02" },
    ];
    expect(
      resolveDutyCandidates({
        rosterStatus: null,
        postedPractitionerId: "n1",
        postedAbsent: false,
        skilled,
      }).map((p) => p.id),
    ).toEqual(["n1", "n2"]);
    expect(
      resolveDutyCandidates({
        rosterStatus: "DRAFT",
        postedPractitionerId: "n1",
        postedAbsent: false,
        skilled,
      }).map((p) => p.id),
    ).toEqual(["n1", "n2"]);
  });

  it("day override wins for OPEN day-bucket staff resolve", () => {
    const skilled = [
      { id: "n1", fullName: "Amina", code: "NR-01" },
      { id: "n2", fullName: "Maya", code: "NR-02" },
    ];
    expect(
      resolveDutyCandidates({
        rosterStatus: "APPROVED",
        postedPractitionerId: "n1",
        posted: skilled[0]!,
        postedAbsent: false,
        skilled,
        dayOverridePractitionerId: "n2",
        dayOverride: skilled[1]!,
      }).map((p) => p.id),
    ).toEqual(["n2"]);
  });

  it("restricts to the posted nurse when approved and present", () => {
    const skilled = [
      { id: "n1", fullName: "Amina", code: "NR-01" },
      { id: "n2", fullName: "Maya", code: "NR-02" },
    ];
    expect(
      resolveDutyCandidates({
        rosterStatus: "APPROVED",
        postedPractitionerId: "n1",
        postedAbsent: false,
        skilled,
      }).map((p) => p.id),
    ).toEqual(["n1"]);
  });

  it("does not silently fall back when the posted nurse is absent (CLI-38b)", () => {
    const skilled = [
      { id: "n1", fullName: "Amina", code: "NR-01" },
      { id: "n2", fullName: "Maya", code: "NR-02" },
    ];
    expect(
      resolveDutyCandidates({
        rosterStatus: "APPROVED",
        postedPractitionerId: "n1",
        postedAbsent: true,
        skilled,
      }).map((p) => p.id),
    ).toEqual([]);
  });

  it("returns empty when approved roster has no posted nurse and no override", () => {
    const skilled = [
      { id: "n1", fullName: "Amina", code: "NR-01" },
      { id: "n2", fullName: "Maya", code: "NR-02" },
    ];
    expect(
      resolveDutyCandidates({
        rosterStatus: "APPROVED",
        postedPractitionerId: null,
        postedAbsent: false,
        skilled,
      }).map((p) => p.id),
    ).toEqual([]);
  });

  it("prefers an explicit day override over the posted nurse", () => {
    const skilled = [
      { id: "n1", fullName: "Amina", code: "NR-01" },
      { id: "n2", fullName: "Maya", code: "NR-02" },
    ];
    expect(
      resolveDutyCandidates({
        rosterStatus: "APPROVED",
        postedPractitionerId: "n1",
        postedAbsent: false,
        skilled,
        dayOverridePractitionerId: "n2",
      }).map((p) => p.id),
    ).toEqual(["n2"]);
  });

  it("uses day override when the posted nurse is absent", () => {
    const skilled = [
      { id: "n1", fullName: "Amina", code: "NR-01" },
      { id: "n2", fullName: "Maya", code: "NR-02" },
    ];
    expect(
      resolveDutyCandidates({
        rosterStatus: "APPROVED",
        postedPractitionerId: "n1",
        postedAbsent: true,
        skilled,
        dayOverridePractitionerId: "n2",
        dayOverride: { id: "n2", fullName: "Maya", code: "NR-02" },
      }).map((p) => p.id),
    ).toEqual(["n2"]);
  });

  it("keeps a posted nurse even without a recorded skill (head-doctor override)", () => {
    const skilled = [{ id: "n2", fullName: "Maya", code: "NR-02" }];
    expect(
      resolveDutyCandidates({
        rosterStatus: "APPROVED",
        postedPractitionerId: "n1",
        posted: { id: "n1", fullName: "Amina", code: "NR-01" },
        postedAbsent: false,
        skilled,
      }).map((p) => p.id),
    ).toEqual(["n1"]);
  });
});

describe("approve reassigns future staff onto the posted nurse", () => {
  const slot = (
    allocationId: string,
    startsAt: string,
    staffMode: "HARD" | "SOFT" = "SOFT",
  ) => ({
    allocationId,
    procedureTypeId: "ampli",
    startsAt: new Date(startsAt),
    endsAt: new Date(new Date(startsAt).getTime() + 15 * 60_000),
    staffMode,
    ymd: "2026-11-02",
  });

  it("puts the monthly post on each future slot and keeps a day override", () => {
    const planned = planRosterStaffReassignment({
      slots: [slot("a1", "2026-11-02T06:00:00.000Z"), slot("a2", "2026-11-02T08:00:00.000Z")],
      occupations: [],
      posts: [{ procedureTypeId: "ampli", practitionerId: "n-oct" }],
      overrides: [{ procedureTypeId: "ampli", ymd: "2026-11-02", practitionerId: "n-sub" }],
      absent: () => false,
    });
    expect(planned.map((row) => row.practitionerId)).toEqual(["n-sub", "n-sub"]);
  });

  it("clears a HARD slot when the posted nurse is already on another procedure", () => {
    const planned = planRosterStaffReassignment({
      slots: [
        slot("early", "2026-11-02T06:00:00.000Z", "HARD"),
        slot("late", "2026-11-02T06:05:00.000Z", "HARD"),
      ],
      occupations: [
        {
          practitionerId: "n1",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:20:00.000Z"),
          staffMode: "SOFT",
        },
      ],
      posts: [{ procedureTypeId: "ampli", practitionerId: "n1" }],
      overrides: [],
      absent: () => false,
    });
    expect(planned.map((row) => row.practitionerId)).toEqual([null, null]);
  });

  it("keeps the earlier HARD slot and leaves the overlapping one empty", () => {
    const planned = planRosterStaffReassignment({
      slots: [
        slot("early", "2026-11-02T06:00:00.000Z", "HARD"),
        slot("late", "2026-11-02T06:05:00.000Z", "HARD"),
      ],
      occupations: [],
      posts: [{ procedureTypeId: "ampli", practitionerId: "n1" }],
      overrides: [],
      absent: () => false,
    });
    expect(planned.map((row) => [row.allocationId, row.practitionerId])).toEqual([
      ["early", "n1"],
      ["late", null],
    ]);
  });

  it("fills two overlapping HARD slots from two posted people", () => {
    const planned = planRosterStaffReassignment({
      slots: [
        slot("early", "2026-11-02T06:00:00.000Z", "HARD"),
        slot("late", "2026-11-02T06:05:00.000Z", "HARD"),
      ],
      occupations: [],
      posts: [
        { procedureTypeId: "ampli", practitionerId: "n1" },
        { procedureTypeId: "ampli", practitionerId: "n2" },
      ],
      overrides: [],
      absent: () => false,
    });
    expect(planned.map((row) => row.practitionerId)).toEqual(["n1", "n2"]);
  });

  it("does not give an absent posted nurse the slot", () => {
    const planned = planRosterStaffReassignment({
      slots: [slot("a1", "2026-11-02T06:00:00.000Z")],
      occupations: [],
      posts: [{ procedureTypeId: "ampli", practitionerId: "n1" }],
      overrides: [],
      absent: (id) => id === "n1",
    });
    expect(planned[0]).toMatchObject({
      practitionerId: null,
      homeResourceId: null,
      miss: true,
      missReason: "absent",
    });
  });

  it("returns the home cabin with the chosen person", () => {
    const planned = planRosterStaffReassignment({
      slots: [slot("a1", "2026-11-02T06:00:00.000Z")],
      occupations: [],
      posts: [
        {
          procedureTypeId: "ampli",
          practitionerId: "n1",
          homeResourceId: "cabin-1",
        },
      ],
      overrides: [],
      absent: () => false,
    });
    expect(planned[0]).toEqual({
      allocationId: "a1",
      practitionerId: "n1",
      homeResourceId: "cabin-1",
      miss: false,
      missReason: null,
    });
  });

  it("skips a person whose home cabin is busy and takes the next free pair", () => {
    const planned = planRosterStaffReassignment({
      slots: [slot("a1", "2026-11-02T06:00:00.000Z", "HARD")],
      occupations: [],
      posts: [
        {
          procedureTypeId: "ampli",
          practitionerId: "n1",
          homeResourceId: "cabin-1",
        },
        {
          procedureTypeId: "ampli",
          practitionerId: "n2",
          homeResourceId: "cabin-2",
        },
      ],
      overrides: [],
      absent: () => false,
      cabinBusy: (resourceId) => resourceId === "cabin-1",
    });
    expect(planned[0]).toEqual({
      allocationId: "a1",
      practitionerId: "n2",
      homeResourceId: "cabin-2",
      miss: false,
      missReason: null,
    });
  });

  it("pass-1 does not steal a foreign seat already held on a home cabin", () => {
    const planned = planRosterStaffReassignment({
      slots: [
        {
          ...slot("a-farida", "2026-12-03T06:00:00.000Z", "HARD"),
          currentResourceId: "cabin-1",
          currentPractitionerId: "n2",
          orderId: "ord-farida",
        },
      ],
      occupations: [],
      posts: [
        {
          procedureTypeId: "ampli",
          practitionerId: "n1",
          homeResourceId: "cabin-1",
          sortOrder: 0,
        },
        {
          procedureTypeId: "ampli",
          practitionerId: "n2",
          homeResourceId: "cabin-2",
          sortOrder: 1,
        },
      ],
      overrides: [],
      absent: () => false,
      cabinOccupations: [],
    });
    expect(planned[0]).toMatchObject({
      allocationId: "a-farida",
      practitionerId: "n2",
      homeResourceId: "cabin-2",
      miss: false,
    });
  });

  it("moves a person off a foreign home onto their own free home", () => {
    const planned = planRosterStaffReassignment({
      slots: [
        {
          ...slot("a-interloper", "2026-12-03T06:00:00.000Z", "HARD"),
          currentResourceId: "cabin-1",
          currentPractitionerId: "n2",
          orderId: "ord-n2",
        },
      ],
      occupations: [],
      posts: [
        {
          procedureTypeId: "ampli",
          practitionerId: "n1",
          homeResourceId: "cabin-1",
          sortOrder: 0,
        },
        {
          procedureTypeId: "ampli",
          practitionerId: "n2",
          homeResourceId: "cabin-2",
          sortOrder: 1,
        },
      ],
      overrides: [],
      absent: () => false,
      cabinOccupations: [
        {
          resourceId: "cabin-1",
          startsAt: new Date("2026-12-03T06:00:00.000Z"),
          endsAt: new Date("2026-12-03T06:30:00.000Z"),
          orderId: "ord-n2",
        },
      ],
    });
    expect(planned[0]).toMatchObject({
      allocationId: "a-interloper",
      practitionerId: "n2",
      homeResourceId: "cabin-2",
      miss: false,
    });
  });

  it("uses the monthly home cabin for a day substitute without override home", () => {
    const planned = planRosterStaffReassignment({
      slots: [slot("a1", "2026-11-02T06:00:00.000Z")],
      occupations: [],
      posts: [
        {
          procedureTypeId: "ampli",
          practitionerId: "n-oct",
          homeResourceId: "cabin-oct",
        },
        {
          procedureTypeId: "ampli",
          practitionerId: "n-sub",
          homeResourceId: "cabin-sub",
        },
      ],
      overrides: [{ procedureTypeId: "ampli", ymd: "2026-11-02", practitionerId: "n-sub" }],
      absent: () => false,
    });
    expect(planned[0]?.homeResourceId).toBe("cabin-sub");
  });

  it("prefers a home-cabin pair before moving another slot onto that person", () => {
    const planned = planRosterStaffReassignment({
      slots: [
        {
          allocationId: "stray",
          procedureTypeId: "other",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:10:00.000Z"),
          staffMode: "HARD",
          ymd: "2026-11-02",
          orderId: "o-stray",
          currentResourceId: "cabin-x",
        },
        {
          allocationId: "home",
          procedureTypeId: "ultra",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:10:00.000Z"),
          staffMode: "HARD",
          ymd: "2026-11-02",
          orderId: "o-home",
          currentResourceId: "cabin-43",
        },
      ],
      occupations: [],
      posts: [
        {
          procedureTypeId: "other",
          practitionerId: "n1",
          homeResourceId: "cabin-43",
          sortOrder: 0,
        },
        {
          procedureTypeId: "ultra",
          practitionerId: "n1",
          homeResourceId: "cabin-43",
          sortOrder: 0,
        },
        {
          procedureTypeId: "other",
          practitionerId: "n2",
          homeResourceId: "cabin-2",
          sortOrder: 1,
        },
      ],
      overrides: [],
      absent: () => false,
      cabinOccupations: [
        {
          resourceId: "cabin-x",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:10:00.000Z"),
          orderId: "o-stray",
        },
        {
          resourceId: "cabin-43",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:10:00.000Z"),
          orderId: "o-home",
        },
      ],
    });
    expect(planned.find((row) => row.allocationId === "home")).toMatchObject({
      practitionerId: "n1",
      homeResourceId: "cabin-43",
      miss: false,
    });
    expect(planned.find((row) => row.allocationId === "stray")).toMatchObject({
      practitionerId: "n2",
      homeResourceId: "cabin-2",
      miss: false,
    });
  });

  it("marks a cross-SKU HARD clash as miss without moving home", () => {
    const planned = planRosterStaffReassignment({
      slots: [
        {
          allocationId: "infra",
          procedureTypeId: "infra",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:10:00.000Z"),
          staffMode: "HARD",
          ymd: "2026-11-02",
          orderId: "o-infra",
          currentResourceId: "cabin-31",
        },
        {
          allocationId: "ultra",
          procedureTypeId: "ultra",
          startsAt: new Date("2026-11-02T06:05:00.000Z"),
          endsAt: new Date("2026-11-02T06:15:00.000Z"),
          staffMode: "HARD",
          ymd: "2026-11-02",
          orderId: "o-ultra",
          currentResourceId: "cabin-43",
        },
      ],
      occupations: [],
      posts: [
        {
          procedureTypeId: "infra",
          practitionerId: "n1",
          homeResourceId: "cabin-31",
          sortOrder: 0,
        },
        {
          procedureTypeId: "ultra",
          practitionerId: "n1",
          homeResourceId: "cabin-43",
          sortOrder: 0,
        },
      ],
      overrides: [],
      absent: () => false,
      cabinOccupations: [
        {
          resourceId: "cabin-31",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:10:00.000Z"),
          orderId: "o-infra",
        },
        {
          resourceId: "cabin-43",
          startsAt: new Date("2026-11-02T06:05:00.000Z"),
          endsAt: new Date("2026-11-02T06:15:00.000Z"),
          orderId: "o-ultra",
        },
      ],
    });
    expect(planned[0]).toMatchObject({
      allocationId: "infra",
      practitionerId: "n1",
      homeResourceId: "cabin-31",
      miss: false,
    });
    expect(planned[1]).toMatchObject({
      allocationId: "ultra",
      practitionerId: null,
      homeResourceId: null,
      miss: true,
      missReason: "all_busy",
    });
  });

  it("frees a home cabin in-pass when an earlier slot leaves it", () => {
    const planned = planRosterStaffReassignment({
      slots: [
        {
          allocationId: "a1",
          procedureTypeId: "ampli",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:15:00.000Z"),
          staffMode: "HARD",
          ymd: "2026-11-02",
          orderId: "o1",
          currentResourceId: "cabin-1",
        },
        {
          allocationId: "a2",
          procedureTypeId: "ampli",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:15:00.000Z"),
          staffMode: "HARD",
          ymd: "2026-11-02",
          orderId: "o2",
          currentResourceId: "cabin-x",
        },
      ],
      occupations: [],
      posts: [
        {
          procedureTypeId: "ampli",
          practitionerId: "n1",
          homeResourceId: "cabin-2",
          sortOrder: 0,
        },
        {
          procedureTypeId: "ampli",
          practitionerId: "n2",
          homeResourceId: "cabin-1",
          sortOrder: 1,
        },
      ],
      overrides: [],
      absent: () => false,
      cabinOccupations: [
        {
          resourceId: "cabin-1",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:15:00.000Z"),
          orderId: "o1",
        },
        {
          resourceId: "cabin-x",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:15:00.000Z"),
          orderId: "o2",
        },
      ],
    });
    // Home-pair first: a1 already on cabin-1 keeps n2 (home cabin-1) instead of
    // moving n1 onto a1 and freeing cabin-1 for a2.
    expect(planned[0]).toMatchObject({
      allocationId: "a1",
      practitionerId: "n2",
      homeResourceId: "cabin-1",
      miss: false,
    });
    expect(planned[1]).toMatchObject({
      allocationId: "a2",
      practitionerId: "n1",
      homeResourceId: "cabin-2",
      miss: false,
    });
  });

  it("does not double-book a home cabin claimed earlier in the same pass", () => {
    const planned = planRosterStaffReassignment({
      slots: [
        {
          allocationId: "a1",
          procedureTypeId: "ampli",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:15:00.000Z"),
          staffMode: "HARD",
          ymd: "2026-11-02",
          orderId: "o1",
          currentResourceId: "cabin-x",
        },
        {
          allocationId: "a2",
          procedureTypeId: "ampli",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:15:00.000Z"),
          staffMode: "HARD",
          ymd: "2026-11-02",
          orderId: "o2",
          currentResourceId: "cabin-y",
        },
      ],
      occupations: [],
      posts: [
        {
          procedureTypeId: "ampli",
          practitionerId: "n1",
          homeResourceId: "cabin-1",
          sortOrder: 0,
        },
        {
          procedureTypeId: "ampli",
          practitionerId: "n2",
          homeResourceId: "cabin-1",
          sortOrder: 1,
        },
      ],
      overrides: [],
      absent: () => false,
      cabinOccupations: [
        {
          resourceId: "cabin-x",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:15:00.000Z"),
          orderId: "o1",
        },
        {
          resourceId: "cabin-y",
          startsAt: new Date("2026-11-02T06:00:00.000Z"),
          endsAt: new Date("2026-11-02T06:15:00.000Z"),
          orderId: "o2",
        },
      ],
    });
    expect(planned[0]?.practitionerId).toBe("n1");
    expect(planned[0]?.homeResourceId).toBe("cabin-1");
    // n1 is staff-busy for the second slot; n2's home is cabin-busy → all_busy.
    expect(planned[1]).toMatchObject({
      practitionerId: null,
      homeResourceId: null,
      miss: true,
      missReason: "all_busy",
    });
  });
});
