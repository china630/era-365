import fs from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "..");

describe("hotel shell contract", () => {
  it("sets desktop root scale and body 1rem typography and page title line-height to 1.75rem", () => {
    const layout = fs.readFileSync(path.join(root, "app/layout.tsx"), "utf8");
    const css = fs.readFileSync(path.join(root, "app/globals.css"), "utf8");
    expect(layout).toContain("text-base");
    expect(css).toContain('font-family: "Segoe UI", system-ui, sans-serif');
    expect(css).toContain("era-desktop-root-scale");
    expect(css).toContain("font-size: 1rem");
    expect(css).toMatch(/body h1\s*\{[^}]*line-height:\s*1\.75rem\s*!important/s);
    expect(css).toContain("align-self: flex-start");
  });

  it("orders status then plan before locale, and keeps the contract bell name", () => {
    const shell = fs.readFileSync(path.join(root, "src/components/HotelOpsShell.tsx"), "utf8");
    const tier = fs.readFileSync(path.join(root, "src/components/HotelHeaderTierBar.tsx"), "utf8");
    expect(tier).toContain('data-era-slot="status"');
    expect(tier).toContain('data-era-slot="plan"');
    expect(shell.indexOf("<HotelHeaderStatus")).toBeGreaterThan(-1);
    expect(shell.indexOf("<HotelHeaderStatus")).toBeLessThan(shell.indexOf("<HotelHeaderPlan"));
    expect(shell.indexOf("<HotelHeaderPlan")).toBeLessThan(shell.indexOf("locale={"));
    expect(shell).toContain("profile?.edition");
    for (const locale of ["az", "ru", "en"] as const) {
      const messages = JSON.parse(
        fs.readFileSync(path.join(root, "messages", `${locale}.json`), "utf8"),
      ) as { notifications?: { bellAria?: string } };
      expect(messages.notifications?.bellAria).toBe("Bildirişlər");
    }
  });

  it("keeps a summary home at /", () => {
    const page = fs.readFileSync(path.join(root, "app/page.tsx"), "utf8");
    expect(page).not.toContain("redirect(");
    expect(page).toContain("PageHeader");
  });
});
