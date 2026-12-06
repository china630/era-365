import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { classify, globMatch, parseAgentScope, reportScope } from "../cloud/era-scope-check.mjs";

const scope = parseAgentScope(`<!-- agent-scope
owns:
  - era-clinic/**
shared_read_only:
  - packages/satellite-kit/**
allow_with_note:
  - docs/acceptance/**
-->`);

test("glob and windows slashes", () => {
  assert.equal(globMatch("era-clinic/**", "era-clinic/app/page.tsx"), true);
  assert.equal(globMatch("era-clinic/**", "era-clinic"), true);
  assert.equal(globMatch("era-clinic/**", "era-hotel-pms/app/x"), false);
  assert.equal(globMatch("packages/satellite-kit/**", "packages\\satellite-kit\\src\\a.ts"), true);
  assert.equal(globMatch("docs/acceptance/**", "docs/acceptance/a.md"), true);
  assert.equal(globMatch("*.md", "readme.md"), true);
  assert.equal(globMatch("*.md", "docs/readme.md"), false);
});

test("classify own, foreign, shared, allow", () => {
  assert.equal(classify(scope, "era-clinic/src/a.ts"), "owned");
  assert.equal(classify(scope, "era-hotel-pms/src/a.ts"), "outside");
  assert.equal(classify(scope, "packages/satellite-kit/src/a.ts"), "shared_read_only");
  assert.equal(classify(scope, "docs/acceptance/x.md"), "allow_with_note");
});

test("temp git repo: untracked and violations", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "era-scope-"));
  const git = (args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
  git(["init"]);
  git(["config", "user.email", "dev@example.com"]);
  git(["config", "user.name", "era-scope-test"]);
  fs.mkdirSync(path.join(dir, "era-clinic"), { recursive: true });
  fs.writeFileSync(path.join(dir, "era-clinic", "own.ts"), "export {}\n");
  git(["add", "era-clinic/own.ts"]);
  git(["commit", "-m", "own"]);
  fs.writeFileSync(path.join(dir, "era-clinic", "extra.ts"), "export {}\n");
  const files = ["era-clinic/own.ts", "era-clinic\\extra.ts", "era-hotel-pms/x.ts", "packages/satellite-kit/src/a.ts", "docs/acceptance/n.md"];
  const { groups, violations } = reportScope(scope, files);
  assert.ok(groups.owned.includes("era-clinic/own.ts"));
  assert.ok(groups.owned.some((f) => f.replace(/\\/g, "/").endsWith("extra.ts")));
  assert.ok(violations.some((f) => f.includes("era-hotel-pms")));
  assert.ok(violations.some((f) => f.includes("satellite-kit")));
  const allowed = reportScope(scope, files, { allowShared: true });
  assert.equal(allowed.violations.some((f) => f.includes("satellite-kit")), false);
  fs.rmSync(dir, { recursive: true, force: true });
});
