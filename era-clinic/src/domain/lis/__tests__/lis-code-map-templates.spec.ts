import path from "node:path";
import { listCodeMapTemplateSummaries, loadCodeMapTemplates } from "@/domain/lis/lis-code-map-template.service";

describe("lis code-map templates", () => {
  const prev = process.cwd();

  beforeAll(() => {
    const clinicRoot = path.resolve(__dirname, "../../../../");
    process.chdir(clinicRoot);
  });

  afterAll(() => {
    process.chdir(prev);
  });

  it("loads complete Mindray, Finecare and Mythic dictionaries", () => {
    const summaries = listCodeMapTemplateSummaries();
    const keys = summaries.map((s) => s.key).sort();
    expect(keys).toEqual(["mindray.bs-series", "orphee.mythic18", "wondfo.finecare-fs114"].sort());
    const mindray = summaries.find((s) => s.key === "mindray.bs-series")!;
    expect(mindray.codes).toBeGreaterThan(80);
    expect(mindray.mapped).toBeGreaterThan(80);
    const fine = summaries.find((s) => s.key === "wondfo.finecare-fs114")!;
    expect(fine.codes).toBeGreaterThan(40);
    const mythic = summaries.find((s) => s.key === "orphee.mythic18")!;
    expect(mythic.codes).toBe(22);
    expect(mythic.mapped).toBe(22);

    const templates = loadCodeMapTemplates();
    const chol = templates
      .find((t) => t.key === "mindray.bs-series")!
      .entries.find((e) => e.deviceCode === "Total Cholesterol");
    expect(chol?.analyteCode).toBe("CHOL");
    expect(chol?.deviceUnit).toBe("mg/dL");
    expect(chol?.needsReview).toBe(false);
    expect(chol?.unitFactor).toBeCloseTo(1 / 38.67, 6);
  });
});
