import * as fs from "node:fs";
import * as path from "node:path";

const API_SRC = path.resolve(__dirname);
const DATABASE_PKG = path.resolve(__dirname, "../../../packages/database");

function namedValueImports(source: string): string[] {
  const names = new Set<string>();
  const re =
    /import\s+(type\s+)?([^'";]+?)\s+from\s+["']@era365\/database["']/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) {
    if (match[1]) continue;
    const clause = match[2].trim();
    const brace = clause.match(/\{([\s\S]*)\}/);
    if (!brace) continue;
    for (const part of brace[1].split(",")) {
      const raw = part.replace(/\/\*[\s\S]*?\*\//g, "").trim();
      if (!raw || raw.startsWith("type ")) continue;
      const head = raw.split(/\s+as\s+/)[0]?.trim();
      if (head && /^[A-Za-z_][A-Za-z0-9_]*$/.test(head)) names.add(head);
    }
  }
  return [...names];
}

function walkTs(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "dist") continue;
      out.push(...walkTs(full));
      continue;
    }
    if (entry.name.endsWith(".ts")) out.push(full);
  }
  return out;
}

describe("@era365/database index.cjs", () => {
  const runtime = require(path.join(DATABASE_PKG, "index.cjs")) as Record<
    string,
    unknown
  >;

  it("exports every named value the api imports", () => {
    const imported = new Set<string>();
    for (const file of walkTs(API_SRC)) {
      const source = fs.readFileSync(file, "utf8");
      if (!source.includes("@era365/database")) continue;
      for (const name of namedValueImports(source)) imported.add(name);
    }
    expect(imported.size).toBeGreaterThan(20);
    const missing = [...imported].filter((name) => runtime[name] === undefined);
    expect(missing).toEqual([]);
  });

  it("exports the site-catalog seeds the public api calls", () => {
    for (const name of [
      "seedSiteCatalog",
      "seedSiteArchitectureEdges",
      "ensureAutoArchitectureEdges",
      "seedSiteIndustryPresets",
      "seedSiteContentV4",
      "seedSitePseoPages",
      "seedLandingModuleMarketing",
      "SITE_SYSTEM_CONFIG_DEFAULTS",
    ]) {
      expect(runtime[name]).toBeDefined();
    }
    expect(typeof runtime.seedSiteContentV4).toBe("function");
    expect(typeof runtime.seedSitePseoPages).toBe("function");
  });

  it("resolves site-pseo-wave1.json from the compiled runtime", () => {
    const compiled = fs.readFileSync(
      path.join(DATABASE_PKG, "runtime-cjs/core/site-pseo-seed.js"),
      "utf8",
    );
    expect(compiled).toContain("prisma/data/site-pseo-wave1.json");
    expect(
      fs.existsSync(
        path.join(DATABASE_PKG, "prisma/data/site-pseo-wave1.json"),
      ),
    ).toBe(true);
  });

  it("resolves site-content-v4.json from the compiled runtime", () => {
    const compiled = fs.readFileSync(
      path.join(DATABASE_PKG, "runtime-cjs/core/site-content-v4-seed.js"),
      "utf8",
    );
    expect(compiled).toContain("prisma/data/site-content-v4.json");
    expect(
      fs.existsSync(
        path.join(DATABASE_PKG, "prisma/data/site-content-v4.json"),
      ),
    ).toBe(true);
  });
});
