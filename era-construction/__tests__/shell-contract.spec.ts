import fs from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "..");

describe("construction shell contract", () => {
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
    const shell = fs.readFileSync(path.join(root, "src/components/ConstructionOpsShell.tsx"), "utf8");
    expect(shell).toContain('data-era-slot="status"');
    expect(shell).toContain('data-era-slot="plan"');
    expect(shell).toContain("profile?.edition");
    const cluster = shell.slice(shell.indexOf("tierBar={"));
    expect(cluster.indexOf("<ConstructionHeaderStatus")).toBeGreaterThan(-1);
    expect(cluster.indexOf("<ConstructionHeaderStatus")).toBeLessThan(cluster.indexOf("<ConstructionHeaderPlan"));
    expect(cluster.indexOf("<ConstructionHeaderPlan")).toBeLessThan(cluster.indexOf("locale={"));
    for (const locale of ["az", "ru", "en"] as const) {
      const messages = JSON.parse(
        fs.readFileSync(path.join(root, "messages", `${locale}.json`), "utf8"),
      ) as { header?: { bellAria?: string }; nav?: { logout?: string } };
      expect(messages.header?.bellAria).toBe("Bildirişlər");
      expect(messages.nav?.logout).toBeTruthy();
    }
  });

  it("keeps a summary home at /", () => {
    const page = fs.readFileSync(path.join(root, "app/page.tsx"), "utf8");
    expect(page).not.toContain("redirect(");
    expect(page).toContain("PageHeader");
  });

  it("serves PWA assets without the staff redirect and leaves /api/ to the network", () => {
    const perms = fs.readFileSync(
      path.join(root, "src/lib/auth/page-route-permissions.ts"),
      "utf8",
    );
    expect(perms).toContain('"/sw.js"');
    expect(perms).toContain('"/manifest.webmanifest"');
    expect(perms).toContain('"/icons/**"');
    const sw = fs.readFileSync(path.join(root, "public/sw.js"), "utf8");
    expect(sw).toContain('url.pathname.startsWith("/api/")');
  });
});
