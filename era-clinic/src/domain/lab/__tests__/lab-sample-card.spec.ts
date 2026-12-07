import { groupOrphansBySample, preferOrderForSample } from "@/domain/lab/lab-sample-card";

describe("finecare sample card", () => {
  it("pins later analytes to the order that already holds the sample", () => {
    const orders = [
      { id: "older" },
      { id: "sample-order" },
    ];
    const pinned = preferOrderForSample(orders, "sample-order");
    expect(pinned.pinned).toBe(true);
    expect(pinned.order?.id).toBe("sample-order");
  });

  it("keeps five Finecare rows of one sample on one unordered card", () => {
    const codes = ["VITD", "PSA", "TSH", "T3", "T4"];
    const rows = codes.map((code) => ({
      sampleKey: "F20918308",
      deviceCode: code,
      analyteCode: code,
    }));
    const groups = groupOrphansBySample(rows);
    expect(groups.size).toBe(1);
    expect(groups.get("F20918308")).toHaveLength(5);
  });
});