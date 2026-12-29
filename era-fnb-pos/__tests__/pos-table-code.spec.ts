import {
  allocateGridPositions,
  inferPrimaryAutonumberFamily,
  inferTableCodePadWidth,
  isTableCodeSlotTaken,
  maxNumericInFamily,
  nextFreeTableCode,
  parseTableNumericSuffix,
  tableCodeFamily,
} from "@/lib/pos-table-code";

describe("pos-table-code", () => {
  it("parses trailing digits from plain and prefixed codes", () => {
    expect(parseTableNumericSuffix("01")).toBe(1);
    expect(parseTableNumericSuffix("1")).toBe(1);
    expect(parseTableNumericSuffix("T-01")).toBe(1);
    expect(parseTableNumericSuffix("Bar 12")).toBe(12);
    expect(parseTableNumericSuffix("VIP")).toBeNull();
  });

  it("pads like existing zero-padded outlet codes", () => {
    expect(nextFreeTableCode(["01", "02"])).toBe("03");
    expect(nextFreeTableCode(["01", "03"])).toBe("04");
    expect(nextFreeTableCode(["1", "2"])).toBe("3");
    expect(nextFreeTableCode(["T-01", "T-02"])).toBe("T-03");
  });

  it("primary family prefers the dominant numeric prefix (T-01,T-02,VIP → T-03)", () => {
    expect(inferPrimaryAutonumberFamily(["T-01", "T-02", "VIP"])).toBe("T-");
    expect(nextFreeTableCode(["T-01", "T-02", "VIP"])).toBe("T-03");
  });

  it("numeric-equivalent codes count as taken in the same family", () => {
    expect(isTableCodeSlotTaken(["1"], "01")).toBe(true);
    expect(isTableCodeSlotTaken(["01"], "1")).toBe(true);
    expect(isTableCodeSlotTaken(["T-1"], "T-01")).toBe(true);
    expect(isTableCodeSlotTaken(["T-01"], "1")).toBe(false);
  });

  it("allocates grid slots avoiding bounding-box overlap", () => {
    const slots = allocateGridPositions(
      [{ posX: 0, posY: 0, width: 96, height: 96 }],
      1,
    );
    expect(slots[0]).toEqual({ posX: 120, posY: 0 });
  });

  it("family pad width is per-prefix", () => {
    expect(inferTableCodePadWidth(["T-01", "T-10"], "T-")).toBe(2);
    expect(tableCodeFamily("01")).toBe("");
    expect(maxNumericInFamily(["01", "30"], "")).toBe(30);
    expect(nextFreeTableCode(["01", "02", "30"])).toBe("31");
  });
});