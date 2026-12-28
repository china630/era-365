import fs from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "..");

describe("clinic shell contract", () => {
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
    const shell = fs.readFileSync(path.join(root, "src/components/ClinicOpsShell.tsx"), "utf8");
    expect(shell).toContain('data-era-slot="status"');
    expect(shell).toContain('data-era-slot="plan"');
    const cluster = shell.slice(shell.indexOf("tierBar={"));
    expect(cluster.indexOf("<ClinicHeaderStatus")).toBeGreaterThan(-1);
    expect(cluster.indexOf("<ClinicHeaderStatus")).toBeLessThan(cluster.indexOf("<ClinicHeaderPlan"));
    expect(cluster.indexOf("<ClinicHeaderPlan")).toBeLessThan(cluster.indexOf("locale={"));
    for (const locale of ["az", "ru", "en"] as const) {
      const messages = JSON.parse(
        fs.readFileSync(path.join(root, "messages", `${locale}.json`), "utf8"),
      ) as { header?: { bellAria?: string } };
      expect(messages.header?.bellAria).toBe("Bildirişlər");
    }
  });
});
