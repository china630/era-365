#!/usr/bin/env node
/**
 * Boots the compiled Nest API (production dist) until listen succeeds or
 * UndefinedModuleException appears. Catches CJS circular-import module wiring
 * failures that unit tests miss.
 *
 * Prerequisites: `npm run build -w @era365/api`, DATABASE_URL with migrations
 * applied, REDIS_URL (defaults redis://127.0.0.1:6379).
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const distDir = resolve(root, "apps/api/dist");
const mainJs = resolve(distDir, "main.js");

if (!existsSync(mainJs)) {
  console.error(
    `[orch app-module-graph] missing ${mainJs}; run npm run build -w @era365/api first`,
  );
  process.exit(1);
}

process.env.NODE_ENV ??= "test";
process.env.REDIS_URL ??= "redis://127.0.0.1:6379";
process.env.PORT ??= "41987";

const bootTimeoutMs = Number(process.env.ORCH_BOOT_CHECK_TIMEOUT_MS ?? 120_000);

let output = "";
const append = (chunk) => {
  output += chunk;
  const tail = output.slice(-12_000);
  if (tail.includes("UndefinedModuleException")) {
    fail("Nest UndefinedModuleException while wiring modules (likely CJS cycle)");
  }
  if (tail.includes("Nest application successfully started") || tail.includes("listening on")) {
    succeed();
  }
};

/** @type {import('node:child_process').ChildProcess | null} */
let proc = null;
let settled = false;
let timer;

function fail(message) {
  if (settled) return;
  settled = true;
  clearTimeout(timer);
  proc?.kill("SIGTERM");
  console.error(`[orch app-module-graph] ${message}\n${output.slice(-8000)}`);
  process.exit(1);
}

function succeed() {
  if (settled) return;
  settled = true;
  clearTimeout(timer);
  proc?.kill("SIGTERM");
  console.info("[orch app-module-graph] compiled AppModule boot OK");
  process.exit(0);
}

proc = spawn(process.execPath, [mainJs], {
  cwd: distDir,
  env: process.env,
  stdio: ["ignore", "pipe", "pipe"],
});
proc.stdout?.on("data", (d) => append(String(d)));
proc.stderr?.on("data", (d) => append(String(d)));
proc.on("error", (err) => fail(err.message));
proc.on("exit", (code) => {
  if (settled) return;
  fail(`process exited with code ${code ?? "?"}`);
});

timer = setTimeout(() => {
  fail(`boot did not reach listen within ${bootTimeoutMs}ms`);
}, bootTimeoutMs);