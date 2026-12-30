#!/usr/bin/env node
/**
 * Boots the compiled Nest API (production dist) until listen + /health OK or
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
const listenPort = Number(process.env.PORT);

let output = "";
/** @type {import('node:child_process').ChildProcess | null} */
let proc = null;
let settled = false;
let timer;
let healthPoll;

function fail(message) {
  if (settled) return;
  settled = true;
  clearTimeout(timer);
  clearInterval(healthPoll);
  proc?.kill("SIGTERM");
  console.error(`[orch app-module-graph] ${message}\n${output.slice(-8000)}`);
  process.exit(1);
}

async function succeed() {
  if (settled) return;
  settled = true;
  clearTimeout(timer);
  clearInterval(healthPoll);
  proc?.kill("SIGTERM");
  console.info("[orch app-module-graph] compiled AppModule boot OK (/health)");
  process.exit(0);
}

const append = (chunk) => {
  output += chunk;
  const tail = output.slice(-12_000);
  if (tail.includes("UndefinedModuleException")) {
    fail("Nest UndefinedModuleException while wiring modules (likely CJS cycle)");
  }
  const listenRe = /ERA 365 Orchestrator API listening on :(\d+)/;
  const listenMatch = tail.match(listenRe);
  if (listenMatch && !healthPoll) {
    const port = Number(listenMatch[1]) || listenPort;
    healthPoll = setInterval(async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/health`);
        if (res.ok) {
          await succeed();
        }
      } catch {
        // server still warming
      }
    }, 200);
  }
};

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
  fail(
    `boot did not log listen banner and /health within ${bootTimeoutMs}ms (expect "ERA 365 Orchestrator API listening on")`,
  );
}, bootTimeoutMs);