import { describe, expect, it } from "vitest";
import { buildCodeMapDrafts, filterAnalytes, splitDeviceCodes } from "./codeMapRows";

describe("splitDeviceCodes", () => {
  it("splits a glued raw name into one code per row", () => {
    expect(splitDeviceCodes("WBC, GRA, PCT")).toEqual(["WBC", "GRA", "PCT"]);
  });
});

describe("buildCodeMapDrafts", () => {
  it("prefills the server suggestion over the local Mythic hint", () => {
    const rows = buildCodeMapDrafts("GRA, HGB, PCT", [
      { deviceCode: "GRA", analyteCode: "NEUT#", unitFactor: null },
      { deviceCode: "HGB", analyteCode: "HGB", unitFactor: 10 },
    ]);
    expect(rows.map((row) => row.deviceCode)).toEqual(["GRA", "HGB", "PCT"]);
    expect(rows[0]?.analyteCode).toBe("NEUT#");
    expect(rows[1]?.unitFactor).toBe("10");
    expect(rows[2]?.analyteCode).toBe("PLT-PCT");
    expect(rows.every((row) => !row.deviceCode.includes(","))).toBe(true);
  });
});

describe("filterAnalytes", () => {
  it("matches a search fragment", () => {
    expect(filterAnalytes(["NEUT#", "LYMPH#", "WBC"], "lym")).toEqual(["LYMPH#"]);
  });
});
