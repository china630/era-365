import fs from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "..");

describe("orch-web shell contract", () => {
  it("sets body font to 13px and page title line-height to 28px", () => {
    const layout = fs.readFileSync(path.join(root, "app/layout.tsx"), "utf8");
    const css = fs.readFileSync(path.join(root, "app/globals.css"), "utf8");
    expect(layout).toContain("text-[13px]");
    expect(css).toContain('font-family: "Segoe UI", system-ui, sans-serif');
    expect(css).toContain("font-size: 13px");
    expect(css).toMatch(/h1\s*\{[^}]*line-height:\s*28px\s*!important/s);
    expect(css).toContain("align-self: flex-start");
  });

  it("orders status then plan before locale, and keeps the contract bell name", () => {
    const shell = fs.readFileSync(path.join(root, "components/layout/orch-header.tsx"), "utf8");
    expect(shell).toContain('data-era-slot="status"');
    expect(shell).toContain('data-era-slot="plan"');
    expect(shell).toContain('fetch("/api/auth/me"');
    const cluster = shell.slice(shell.indexOf("tierBar={"));
    expect(cluster.indexOf("<OrchHeaderStatus")).toBeGreaterThan(-1);
    expect(cluster.indexOf("<OrchHeaderStatus")).toBeLessThan(cluster.indexOf('data-era-slot="plan"'));
    expect(cluster.indexOf('data-era-slot="plan"')).toBeLessThan(cluster.indexOf("locale={"));
    const bell = fs.readFileSync(
      path.join(root, "components/notifications/orch-notification-bell.tsx"),
      "utf8",
    );
    expect(bell).toContain('tHeader("bellAria")');
    expect(bell).toContain('tHeader("bellTitle")');
    expect(bell).toContain('tHeader("bellEmpty")');
    for (const locale of ["az", "ru", "en"] as const) {
      const messages = JSON.parse(
        fs.readFileSync(path.join(root, "messages", `${locale}.json`), "utf8"),
      ) as { header?: { bellAria?: string; bellTitle?: string }; nav?: { access?: string } };
      expect(messages.header?.bellAria).toBe("Bildirişlər");
      expect(messages.header?.bellTitle).toBeTruthy();
      expect(messages.nav?.access).toBeTruthy();
    }
  });

  it("serves PWA assets without an auth redirect and leaves /api/ to the network", () => {
    const middleware = fs.readFileSync(path.join(root, "middleware.ts"), "utf8");
    expect(middleware).toContain('"/sw.js"');
    expect(middleware).toContain('"/manifest.webmanifest"');
    expect(middleware).toContain('"/icons/"');
    expect(middleware).toContain("isPublicAsset");
    const sw = fs.readFileSync(path.join(root, "public/sw.js"), "utf8");
    expect(sw).toContain('url.pathname.startsWith("/api/")');
  });
});
