jest.mock("@/lib/prisma", () => ({ prisma: {} }));

import { rawResultWaitsForExplicitSend } from "@/domain/lab/lab-send-policy";

describe("rawResultWaitsForExplicitSend", () => {
  it("holds connector manual entry when the org send mode is manual", () => {
    expect(rawResultWaitsForExplicitSend({ source: "MANUAL", protocol: "MANUAL" }, "MANUAL")).toBe(true);
  });

  it("holds analyzer rows in manual mode and lets web manual entry apply", () => {
    expect(rawResultWaitsForExplicitSend({ source: "INSTRUMENT", protocol: "HL7" }, "MANUAL")).toBe(true);
    expect(rawResultWaitsForExplicitSend({ source: "MANUAL", protocol: null }, "MANUAL")).toBe(false);
  });

  it("does not hold when auto send is on", () => {
    expect(rawResultWaitsForExplicitSend({ source: "MANUAL", protocol: "MANUAL" }, "AUTO")).toBe(false);
  });
});
