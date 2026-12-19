import fs from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "..");

describe("orch-web viewport themeColor", () => {
  it("exports themeColor from viewport, not metadata", () => {
    const layout = fs.readFileSync(path.join(root, "app/layout.tsx"), "utf8");
    expect(layout).toContain("export const viewport: Viewport");
    expect(layout).toContain('themeColor: "#2C3E50"');
    expect(layout).not.toMatch(/generateMetadata[\s\S]*themeColor/);
    expect(layout).not.toContain('name="theme-color"');
  });

  it("does not set themeColor in other metadata exports", () => {
    const appDir = path.join(root, "app");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(tsx|ts)$/.test(entry.name)) files.push(full);
      }
    };
    walk(appDir);

    for (const file of files) {
      if (file.endsWith(`${path.sep}layout.tsx`) && file.includes(`${path.sep}app${path.sep}layout.tsx`)) {
        continue;
      }
      const src = fs.readFileSync(file, "utf8");
      expect(src).not.toContain("themeColor");
    }
  });
});
