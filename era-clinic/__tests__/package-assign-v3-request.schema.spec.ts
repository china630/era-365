import { packageAssignV3RequestSchema } from "@/domain/sanatorium/package-assign-v3-request.schema";

describe("packageAssignV3RequestSchema", () => {
  it("keeps Saxla start and Досадить seat ids for commit", () => {
    const body = {
      baseVersion: "v1",
      startOn: "2026-12-23",
      startHm: "10:30",
      seatOrderIds: ["ord-a", "ord-b"],
      lanes: [{ procedureCode: "PHY", autoTarget: 1, kind: "package" as const }],
    };
    const parsed = packageAssignV3RequestSchema.parse(body);
    expect(parsed.startOn).toBe("2026-12-23");
    expect(parsed.startHm).toBe("10:30");
    expect(parsed.seatOrderIds).toEqual(["ord-a", "ord-b"]);
  });

  it("strips unknown keys", () => {
    const parsed = packageAssignV3RequestSchema.parse({
      startOn: "2026-12-23",
      startHm: "09:00",
      unknownField: true,
    });
    expect(parsed).not.toHaveProperty("unknownField");
    expect(parsed.startHm).toBe("09:00");
  });
});