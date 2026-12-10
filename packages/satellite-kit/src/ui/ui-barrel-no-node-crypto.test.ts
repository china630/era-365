import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

describe("ui barrel stays browser-safe", () => {
  it("does not import Node password/scrypt via staff-login-org", () => {
    const barrel = readFileSync(join(__dirname, "index.js"), "utf8");
    assert.equal(
      barrel.includes("staff-login-org.js"),
      false,
      "ui/index must not import server staff-login-org (crypto.scrypt)",
    );
    assert.equal(barrel.includes("password.js"), false);
    assert.equal(barrel.includes("staff-login-org-storage"), true);
    assert.equal(
      barrel.includes("time/baku"),
      false,
      "ui/index must not import @era/satellite-kit/time (clients import the time subpath)",
    );
  });

  it("does not reach node:crypto, node:fs, or the secrets envelope from the ui barrel", () => {
    const root = join(__dirname, "..");
    const seen = new Set<string>();
    const banned = ["node:crypto", "node:fs", "secrets/envelope", "secrets/store", "secrets/read"];
    function walk(file: string) {
      if (seen.has(file) || !existsSync(file)) return;
      seen.add(file);
      const text = readFileSync(file, "utf8");
      const specs = text.matchAll(/(?:from\s+|require\(|import\()\s*["']([^"']+)["']/g);
      for (const spec of specs) {
        const target = spec[1];
        const hit = banned.find((token) => target === token || target.includes(token));
        assert.equal(hit, undefined, `${file} imports ${target}`);
      }
      const imports = text.matchAll(/(?:from\s+|require\(|import\()\s*["'](\.[^"']+)["']/g);
      for (const match of imports) {
        const target = match[1];
        const base = join(file, "..", target);
        const candidates = [base, `${base}.js`, `${base}.ts`, join(base, "index.js")];
        const next = candidates.find((item) => existsSync(item) && !item.endsWith(".ts"));
        if (next) walk(next);
      }
    }
    walk(join(root, "ui/index.js"));
  });

  it("keeps the secrets barrel off the database reader", () => {
    const barrel = readFileSync(join(__dirname, "../secrets/index.js"), "utf8");
    assert.equal(barrel.includes("./store"), false);
    assert.equal(barrel.includes("./envelope"), false);
    assert.equal(barrel.includes("pg"), false);
  });
});
