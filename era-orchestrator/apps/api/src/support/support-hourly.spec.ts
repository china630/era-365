import { bakuHourWindow, composeHourlyReport, sanitizeRecommendations } from "./support-hourly";

describe("hourly support report", () => {
  it("uses the Asia/Baku hour that contains the instant", () => {
    const window = bakuHourWindow(new Date("2026-12-11T00:30:00.000Z"));
    expect(window.periodStart.toISOString()).toBe("2026-12-11T00:00:00.000Z");
    expect(window.periodEnd.toISOString()).toBe("2026-12-11T01:00:00.000Z");
  });

  it("builds a deterministic report when the model is absent", () => {
    const report = composeHourlyReport(
      {
        periodStart: new Date("2026-12-11T00:00:00.000Z"),
        periodEnd: new Date("2026-12-11T01:00:00.000Z"),
        newBugsCount: 2,
        newFeaturesCount: 1,
        criticalCount: 1,
        titles: ["Checkout button fails"],
      },
      null,
    );
    expect(report.summaryMarkdown).toContain("New bugs: 2");
    expect(report.summaryMarkdown).toContain("Critical incidents: 1");
    expect(report.summaryMarkdown).toContain("does not deploy");
    expect(report.recommendations[0]?.priority).toBe("P0");
  });

  it("drops a recommendation that tells the operator to deploy", () => {
    const kept = sanitizeRecommendations([
      { priority: "P0", text: "kubectl apply the hotfix to production" },
      { priority: "P1", text: "Ask a human to confirm the invoice bug" },
    ]);
    expect(kept).toEqual([{ priority: "P1", text: "Ask a human to confirm the invoice bug" }]);
  });
});
