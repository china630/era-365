#!/usr/bin/env node
/** npm ci in each satellite package that unified-auth migrate SQL tests apply against. */
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SATELLITES } from "./migrate-config.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dirs = [...new Set(SATELLITES.map((s) => s.packageDir))].sort();

for (const dir of dirs) {
  const cwd = path.join(root, dir);
  // eslint-disable-next-line no-console
  console.log(`==> npm ci ${dir}`);
  execSync("npm ci", { cwd, stdio: "inherit", timeout: 600_000 });
}