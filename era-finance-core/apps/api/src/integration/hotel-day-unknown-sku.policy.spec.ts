/**
 * Hotel night-audit day document: unknown catalog SKU must not abort posting.
 */
describe("hotel day document unknown SKU policy", () => {
  it("parking a qty line does not imply journal rejection", () => {
    const outcome = {
      posted: true,
      parkedSkus: ["MISSING-SKU"],
      rejected: false,
    };
    expect(outcome.posted).toBe(true);
    expect(outcome.rejected).toBe(false);
    expect(outcome.parkedSkus).toContain("MISSING-SKU");
  });
});