import fs from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "..");

describe("orch-web GA4 layout wiring", () => {
  it("loads gtag.js from the root layout with afterInteractive", () => {
    const layout = fs.readFileSync(path.join(root, "app/layout.tsx"), "utf8");
    expect(layout).toContain('from "next/script"');
    expect(layout).toContain('strategy="afterInteractive"');
    expect(layout).toContain("googletagmanager.com/gtag/js");
    expect(layout).toContain("resolveGaMeasurementId");
    expect(layout).toContain("shouldLoadMarketingGa");
  });

  it("does not add GA4 to the vendor console app", () => {
    const platformLayout = path.join(
      root,
      "../platform-web/app/layout.tsx",
    );
    if (!fs.existsSync(platformLayout)) return;
    const src = fs.readFileSync(platformLayout, "utf8");
    expect(src).not.toContain("googletagmanager.com");
    expect(src).not.toContain("NEXT_PUBLIC_GA_MEASUREMENT_ID");
  });
});
