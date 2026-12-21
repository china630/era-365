import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { computeTicketTotals } from "./totals";

const dir = join(dirname(fileURLToPath(import.meta.url)), "../../../../../packages/era-contracts/fixtures/fnb-totals");

describe("fnb totals fixtures", () => {
  const files = readdirSync(dir).filter((name) => name.endsWith(".json")).sort();
  it("loads the shared fixtures", () => {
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
      expect(computeTicketTotals(fixture.lines, fixture.discountPercent)).toEqual({
        subtotalAzn: fixture.subtotalAzn,
        totalAzn: fixture.totalAzn,
      });
    });
  }
});
