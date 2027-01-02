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

  it("Shift/online/clock status rail lives in footer not header", () => {
    const header = fs.readFileSync(path.join(root, "src/components/new-mode/NewModeHeader.tsx"), "utf8");
    expect(header).not.toMatch(/NewModeShiftBar/);
    expect(header).not.toMatch(/OfflineStatusChip/);
    expect(header).not.toMatch(/NewModeClock/);
    const pos = fs.readFileSync(path.join(root, "src/components/elektra/ElektraPos.tsx"), "utf8");
    expect(pos).toMatch(/NewModeStatusRail/);
  });

  it("Header search field includes magnifier submit control on the right", () => {
    const field = fs.readFileSync(path.join(root, "src/components/new-mode/NewModeSearchField.tsx"), "utf8");
    const searchIdx = field.indexOf("<Search className");
    const inputIdx = field.indexOf("<input");
    expect(searchIdx).toBeGreaterThan(inputIdx);
    expect(field).toMatch(/e\.key === "Enter"/);
    const header = fs.readFileSync(path.join(root, "src/components/new-mode/NewModeHeader.tsx"), "utf8");
    expect(header).toMatch(/NewModeSearchField/);
    expect(header).toMatch(/onHallSearchSubmit/);
  });

  it("New-mode header shows waiter chip before bell on the right", () => {
    const header = fs.readFileSync(path.join(root, "src/components/new-mode/NewModeHeader.tsx"), "utf8");
    const bellIdx = header.indexOf("<NewModeNotificationBell");
    const waiterIdx = header.lastIndexOf("staffName ?");
    expect(waiterIdx).toBeGreaterThan(-1);
    expect(waiterIdx).toBeLessThan(bellIdx);
    expect(header).not.toMatch(/brand[\s\S]{0,400}staffName \?[\s\S]{0,200}PinOutletSwitch/);
  });

  it("New-mode header centers one search field (hall table vs order dish) and groups hall toolbar", () => {
    const header = fs.readFileSync(path.join(root, "src/components/new-mode/NewModeHeader.tsx"), "utf8");
    expect(header).toMatch(/grid-cols-\[minmax\(0,1fr\)_auto_minmax\(0,1fr\)\]/);
    expect(header).toMatch(/hallSearchQuery/);
    expect(header).toMatch(/screen === "hall" \?/);
    expect(header).toMatch(/NewModeDishSearch/);
    expect(header).toMatch(/siparisOpen/);
    const pos = fs.readFileSync(path.join(root, "src/components/elektra/ElektraPos.tsx"), "utf8");
    expect(pos).toMatch(/justify-center border-b/);
    expect(pos).not.toMatch(/placeholder=\{t\("searchTable"\)\}/);
  });

  it("Shift bar keeps X/Z in overflow menu only", () => {
    const shift = fs.readFileSync(path.join(root, "src/components/new-mode/NewModeShiftBar.tsx"), "utf8");
    expect(shift).not.toMatch(/t\("xReport"\)/);
    const menu = fs.readFileSync(path.join(root, "src/components/new-mode/NewModeOverflowMenu.tsx"), "utf8");
    expect(menu).toMatch(/"xReport"/);
    expect(menu).toMatch(/flyoutBranch/);
    expect(menu).not.toMatch(/toggleGroup/);
  });

  it("Order grid uses dishesForOrderGrid so empty search still lists dishes", () => {
    const pos = fs.readFileSync(path.join(root, "src/components/elektra/ElektraPos.tsx"), "utf8");
    expect(pos).toMatch(/dishesForOrderGrid/);
  });

  it("F&B shell nav uses nested groups", () => {
    const shell = fs.readFileSync(path.join(root, "src/components/FnbOpsShell.tsx"), "utf8");
    expect(shell).toContain('key: "groupPos"');
    expect(shell).toContain("filterFnbNavTree");
  });
});