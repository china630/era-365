import { pickUnrecognizedHost } from "@/domain/lab/lab-sample-card";

describe("pickUnrecognizedHost", () => {
  const open = {
    orderId: "ord-1",
    itemStatus: "PARTIAL",
    analytes: [{ rawResultId: "raw-wbc" }],
  };

  it("puts a fully unrecognised sample on the open order panel", () => {
    const host = pickUnrecognizedHost(
      [open],
      { sampleGroup: "002767\tmythic-18-tcp\t2026-12-07", labOrderIdHint: null },
      () => "other-sample",
    );
    expect(host).toBe(open);
  });

  it("returns null when the patient has no open panel", () => {
    const host = pickUnrecognizedHost(
      [{ orderId: null, analytes: [] }],
      { sampleGroup: "002767\tmindray\t2026-12-07", labOrderIdHint: null },
      () => "",
    );
    expect(host).toBeNull();
  });
});
