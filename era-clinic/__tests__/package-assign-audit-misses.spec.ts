import { packageAssignAuditPayload } from "@/domain/sanatorium/package-assign-audit";

describe("package assign commit audit", () => {
  it("stores startHour and searchHour for repeat Saxla", () => {
    const payload = packageAssignAuditPayload({
      startOn: "2026-12-19",
      startHour: 15,
      searchHour: 15,
      lineCount: 1,
      placed: 1,
      cancelled: 0,
      misses: [],
      unplaced: [],
      unmoved: [],
    });
    expect(payload.startHour).toBe(15);
    expect(payload.searchHour).toBe(15);
    expect(payload.startOn).toBe("2026-12-19");
  });

  it("stores misses[] with a verdict per day and no free windows", () => {
    const payload = packageAssignAuditPayload({
      lineCount: 1,
      placed: 0,
      cancelled: 0,
      misses: [
        {
          ymd: "2026-12-19",
          procedureCode: "SVC-A",
          procedureName: "Procedure A",
          reason: "cabin_busy",
          days: [
            { ymd: "2026-12-18", reason: "same_day" },
            {
              ymd: "2026-12-19",
              reason: "day_full",
              block: "BATH",
              limit: 1,
              used: 1,
              codes: ["SVC-B"],
            },
          ],
        },
      ],
      unplaced: [
        {
          procedureCode: "SVC-A",
          qty: 1,
          reason: "cabin_busy",
          days: [
            { ymd: "2026-12-18", reason: "same_day" },
            { ymd: "2026-12-19", reason: "day_full", block: "BATH", limit: 1, used: 1, codes: ["SVC-B"] },
          ],
        },
      ],
      unmoved: [],
    });
    expect(payload.missCount).toBe(1);
    expect(payload.misses).toEqual([
      {
        ymd: "2026-12-19",
        procedureCode: "SVC-A",
        procedureName: "Procedure A",
        reason: "cabin_busy",
        days: [
          { ymd: "2026-12-18", reason: "same_day" },
          {
            ymd: "2026-12-19",
            reason: "day_full",
            block: "BATH",
            limit: 1,
            used: 1,
            codes: ["SVC-B"],
          },
        ],
      },
    ]);
    const unplaced = payload.unplaced as Array<{ days?: unknown }>;
    expect(unplaced[0]?.days).toHaveLength(2);
    expect(JSON.stringify(payload)).not.toMatch(/window/i);
  });
});
