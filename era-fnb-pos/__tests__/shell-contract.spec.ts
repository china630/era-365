import fs from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "..");

describe("fnb shell contract", () => {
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
    const shell = fs.readFileSync(path.join(root, "src/components/FnbOpsShell.tsx"), "utf8");
    expect(shell).toContain('data-era-slot="status"');
    expect(shell).toContain('data-era-slot="plan"');
    expect(shell.indexOf("<FnbHeaderStatus")).toBeGreaterThan(-1);
    expect(shell.indexOf("<FnbHeaderStatus")).toBeLessThan(shell.indexOf("<FnbHeaderPlan"));
    expect(shell.indexOf("<FnbHeaderPlan")).toBeLessThan(shell.indexOf("locale={"));
    expect(shell).toContain("profile?.edition");
    for (const locale of ["az", "ru", "en"] as const) {
      const messages = JSON.parse(
        fs.readFileSync(path.join(root, "messages", `${locale}.json`), "utf8"),
      ) as { header?: { bellAria?: string } };
      expect(messages.header?.bellAria).toBe("Bildirişlər");
    }
  });

  it("keeps a summary home at /", () => {
    const page = fs.readFileSync(path.join(root, "app/page.tsx"), "utf8");
    const home = fs.readFileSync(path.join(root, "src/components/HomeDashboard.tsx"), "utf8");
    expect(page).not.toContain("redirect(");
    expect(home).toContain("PageHeader");
  });

  it("serves the service worker without the staff redirect", () => {
    const perms = fs.readFileSync(
      path.join(root, "src/lib/auth/page-route-permissions.ts"),
      "utf8",
    );
    expect(perms).toContain('"/sw.js"');
  });
});
