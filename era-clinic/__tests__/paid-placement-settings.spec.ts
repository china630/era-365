import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parsePaidPlacementMode } from "@/domain/sanatorium/paid-placement-mode";

describe("paid placement settings (PR-3)", () => {
  it("defaults unknown clinic placement to AUTO", () => {
    expect(parsePaidPlacementMode(undefined)).toBe("AUTO");
    expect(parsePaidPlacementMode(null)).toBe("AUTO");
    expect(parsePaidPlacementMode("")).toBe("AUTO");
    expect(parsePaidPlacementMode("NOPE")).toBe("AUTO");
    expect(parsePaidPlacementMode("DAY_MANUAL")).toBe("DAY_MANUAL");
    expect(parsePaidPlacementMode("DAY_TIME_MANUAL")).toBe("DAY_TIME_MANUAL");
  });

  it("migration only adds columns with defaults", () => {
    const sql = readFileSync(
      join(
        __dirname,
        "../prisma/migrations/20261216210000_paid_placement_settings/migration.sql",
      ),
      "utf8",
    );
    expect(sql).toMatch(/ADD COLUMN "paid_placement_mode"/);
    expect(sql).toMatch(/ADD COLUMN "allow_paid_same_day_repeat" BOOLEAN NOT NULL DEFAULT false/);
    expect(sql).not.toMatch(/UPDATE\s+"ProcedureOrder"/i);
    expect(sql).not.toMatch(/DROP COLUMN/i);
  });

  it("the current assign planner does not read the new settings", () => {
    const root = join(__dirname, "../src/domain");
    const planner = [
      "sanatorium/package-assign.service.ts",
      "sanatorium/package-assign-commit.service.ts",
      "planning/slot-decision.ts",
    ]
      .map((rel) => readFileSync(join(root, rel), "utf8"))
      .join("\n");
    expect(planner).not.toContain("allowPaidSameDayRepeat");
    expect(planner).not.toContain("paidPlacementMode");
  });
});
