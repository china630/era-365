import { describe, expect, it } from "vitest";
import { nextRestorePollMs } from "./staffRestoreLoop";

describe("staffRestoreLoop", () => {
  it("backs off restore polling up to a cap", () => {
    expect(nextRestorePollMs(0)).toBe(2000);
    expect(nextRestorePollMs(1)).toBe(3500);
    expect(nextRestorePollMs(10)).toBe(15000);
  });
});