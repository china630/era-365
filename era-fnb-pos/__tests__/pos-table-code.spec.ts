import {
  allocateGridPositions,
  inferTableCodePadWidth,
  inferTableCodePrefix,
  maxNumericTableCode,
  nextFreeTableCode,
  parseTableNumericSuffix,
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

  it("max+1 skips occupied numeric gaps only when filling auto codes", () => {
    expect(maxNumericTableCode(["01", "T-01", "9"])).toBe(9);
    expect(nextFreeTableCode(["01", "03"], { startFrom: 2 })).toBe("02");
  });

  it("allocates grid slots 6 per row at 120px", () => {
    const slots = allocateGridPositions([{ posX: 0, posY: 0 }], 2);
    expect(slots).toEqual([
      { posX: 120, posY: 0 },
      { posX: 240, posY: 0 },
    ]);
  });

  it("infer prefix and pad width consistently", () => {
    const codes = ["T-01", "T-10"];
    const prefix = inferTableCodePrefix(codes);
    expect(prefix).toBe("T-");
    expect(inferTableCodePadWidth(codes, prefix)).toBe(2);
  });
});