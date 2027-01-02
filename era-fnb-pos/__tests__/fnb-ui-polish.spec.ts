import fs from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "..");

describe("FNB POS UI polish (floor / PIN / nav)", () => {
  it("Elektra hall poll refreshes silently without a loading banner", () => {
    const src = fs.readFileSync(path.join(root, "src/components/elektra/ElektraPos.tsx"), "utf8");
    expect(src).toMatch(/load\(\{ silent: true \}\)/);
    expect(src).toMatch(/setInterval\(\(\) => void load\(\{ silent: true \}\), 10_000\)/);
    expect(src).toMatch(/grid-cols-10/);
    expect(src).not.toMatch(/\{loading \? <p className="p-4/);
  });

  it("PIN terminal outlet picker uses wide tiles (not primary inline-flex buttons)", () => {
    const pin = fs.readFileSync(path.join(root, "app/pin/page.tsx"), "utf8");
    expect(pin).toContain("OutletTileGrid");
    expect(pin).not.toMatch(/MODAL_FOOTER_PRIMARY_CLASS} w-full justify-start/);
  });

  it("New-mode header hides Sifarişlər until an order screen is open", () => {
    const header = fs.readFileSync(path.join(root, "src/components/new-mode/NewModeHeader.tsx"), "utf8");
    expect(header).toMatch(/screen === "order"/);
    expect(header).not.toMatch(/siparisOpen/);
  });

  it("F&B shell nav uses nested groups", () => {
    const shell = fs.readFileSync(path.join(root, "src/components/FnbOpsShell.tsx"), "utf8");
    expect(shell).toContain('key: "groupPos"');
    expect(shell).toContain("filterFnbNavTree");
  });
});