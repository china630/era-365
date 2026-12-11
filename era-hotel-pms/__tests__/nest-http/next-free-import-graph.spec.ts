import fs from "node:fs";
import path from "node:path";
import { getAgencySession } from "@/lib/auth/agency-session";
import { assertHotelApiEntitled } from "@/lib/hotel-module-gate";
import { runWithNestHttp } from "@/lib/nest-http-context";
import * as kit from "@era/satellite-kit";

const root = path.join(__dirname, "../..");

function resolveFile(spec: string, fromFile: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = path.join(root, "src", spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(fromFile), spec);
  else return null;
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")];
  return candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile()) ?? null;
}

function nextImportsFrom(file: string): string[] {
  const source = fs.readFileSync(file, "utf8");
  const specs: string[] = [];
  for (const match of source.matchAll(/from\s+["']([^"']+)["']/g)) specs.push(match[1]);
  for (const match of source.matchAll(/import\s*\(\s*["']([^"']+)["']/g)) specs.push(match[1]);
  for (const match of source.matchAll(/require\s*\(\s*["']([^"']+)["']/g)) specs.push(match[1]);
  return specs.filter((spec) => spec === "next" || spec.startsWith("next/"));
}

function walkLocalGraph(entry: string): { files: string[]; nextHits: string[] } {
  const nextHits: string[] = [];
  const files: string[] = [];
  const seen = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop();
    if (!file || seen.has(file)) continue;
    seen.add(file);
    if (!fs.existsSync(file)) continue;
    files.push(file);
    const source = fs.readFileSync(file, "utf8");
    const nextSpecs = nextImportsFrom(file);
    if (nextSpecs.length > 0) nextHits.push(`${path.relative(root, file)} -> ${nextSpecs.join(", ")}`);
    for (const match of source.matchAll(/(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g)) {
      const resolved = resolveFile(match[1], file);
      if (resolved) queue.push(resolved);
    }
  }
  return { files, nextHits: nextHits.sort() };
}

function moduleLevelGetSecret(file: string): string[] {
  const lines = fs.readFileSync(file, "utf8").split(/\n/);
  const hits: string[] = [];
  let depth = 0;
  for (let i = 0; i < lines.length; i++) {
    const stripped = lines[i].replace(/\/\/.*$/, "");
    if (depth === 0 && /\bgetSecret\s*\(/.test(stripped) && !/function\s+getSecret/.test(stripped)) {
      hits.push(`${path.relative(root, file)}:${i + 1}`);
    }
    for (const ch of stripped) {
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
    }
  }
  return hits;
}

describe("Nest import graph", () => {
  const graph = walkLocalGraph(path.join(root, "nest/main.ts"));

  it("nest/main.ts does not reach next/*", () => {
    expect(graph.nextHits).toEqual([]);
  });

  it("keeps the App Router next/headers adapter outside the Nest graph", () => {
    const adapter = path.join(root, "src/lib/auth/next-request.ts");
    const source = fs.readFileSync(adapter, "utf8");
    expect(source).toContain('from "next/headers"');
    expect(graph.files.some((file) => path.resolve(file) === path.resolve(adapter))).toBe(false);
  });

  it("does not call getSecret at module scope", () => {
    const hits = graph.files.flatMap((file) => moduleLevelGetSecret(file));
    expect(hits).toEqual([]);
  });

  it("reads an agency cookie from the Nest frame", async () => {
    await expect(getAgencySession()).rejects.toMatchObject({ status: 401 });
    const session = await runWithNestHttp(
      {
        headers: { cookie: "era_agency_session=agency-token" },
        originalUrl: "/api/agency/ledger",
        method: "GET",
      },
      () => getAgencySession(),
    );
    expect(session.agencyId).toBe("agency-1");
  });

  it("reads the hotel module path from the Nest frame", async () => {
    const spy = jest.spyOn(kit, "resolveHotelModuleForPathname");
    await assertHotelApiEntitled(undefined, "11111111-1111-4111-8111-111111111111");
    expect(spy).not.toHaveBeenCalled();
    await runWithNestHttp(
      { headers: {}, originalUrl: "/api/tours/departures", method: "GET" },
      () => assertHotelApiEntitled(undefined, "11111111-1111-4111-8111-111111111111"),
    );
    expect(spy).toHaveBeenCalledWith("/api/tours/departures");
    spy.mockRestore();
  });
});
