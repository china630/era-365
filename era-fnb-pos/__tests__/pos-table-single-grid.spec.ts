import fs from "fs";
import path from "path";
import { allocateGridPositions, POS_TABLE_DEFAULT_SIZE } from "@/lib/pos-table-code";

const tablesController = path.join(
  __dirname,
  "../nest/native/controllers/tables.ts",
);

describe("single POST /api/tables grid placement (approved behavior)", () => {
  it("controller allocates one grid slot from existing hall layout", () => {
    const src = fs.readFileSync(tablesController, "utf8");
    expect(src).toMatch(/allocateGridPositions\(layoutBoxes,\s*1\)/);
    expect(src).toMatch(/posX:\s*grid\?\.posX/);
    expect(src).toMatch(/posY:\s*grid\?\.posY/);
  });

  it("places next to an occupied default-sized table at origin", () => {
    const [slot] = allocateGridPositions(
      [{ posX: 0, posY: 0, width: POS_TABLE_DEFAULT_SIZE.width, height: POS_TABLE_DEFAULT_SIZE.height }],
      1,
    );
    expect(slot).toEqual({ posX: 120, posY: 0 });
  });
});