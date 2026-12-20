import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { computeTicketTotals } from "@/lib/fnb-totals";

const dir = join(__dirname, "../../packages/era-contracts/fixtures/fnb-totals");

describe("fnb totals fixtures", () => {
  const files = readdirSync(dir).filter((name) => name.endsWith(".json")).sort();

  it("has shared fixtures", () => {
    expect(files.length).toBeGreaterThanOrEqual(5);
  });

  for (const file of files) {
    it(file, () => {
      const fixture = JSON.parse(readFileSync(join(dir, file), "utf8")) as {
        discountPercent: number;
        lines: { qty: number; unitPriceAzn: number; kitchenStatus: string; lineOp?: string }[];
        subtotalAzn: number;
        totalAzn: number;
      };
      const got = computeTicketTotals(fixture.lines, fixture.discountPercent);
      expect(got.subtotalAzn).toBe(fixture.subtotalAzn);
      expect(got.totalAzn).toBe(fixture.totalAzn);
    });
  }
});
