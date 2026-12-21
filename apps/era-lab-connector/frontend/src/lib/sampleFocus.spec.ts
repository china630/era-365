import { describe, expect, it } from "vitest";
import { matchesSampleFocus } from "./sampleFocus";

describe("matchesSampleFocus", () => {
  it("keeps every row when no sample is selected", () => {
    expect(matchesSampleFocus("002767", null)).toBe(true);
  });

  it("keeps only the selected sample", () => {
    expect(matchesSampleFocus("002767", "002767")).toBe(true);
    expect(matchesSampleFocus("002768", "002767")).toBe(false);
    expect(matchesSampleFocus(null, "002767")).toBe(false);
  });
});
