#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderMaintenanceOverlay, REPO_ROOT } from "./render-maintenance-overlay.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const contracts = require(
  process.env.ERA_CONTRACTS_MAINTENANCE_ENTRY?.trim() ??
    resolve(REPO_ROOT, "packages/era-contracts/dist/maintenance/index.js"),
);

const allowed = new Set([
  "global",
  "clinic",
  "hotel",
  "fnb",
  "finance",
  "crm",
  "hr",
  "warehouse",
  "procurement",
]);

const [mode, ...scopesArg] = process.argv.slice(2);
if (mode !== "on" && mode !== "off") {
  console.error("Usage: toggle-maintenance-scopes.mjs on|off <scope>...");
  process.exit(1);
}
for (const s of scopesArg) {
  if (!allowed.has(s)) {
    console.error("Unknown scope:", s);
    process.exit(1);
  }
}

const statePath =
  process.env.MAINTENANCE_STATE_PATH ??
  resolve(REPO_ROOT, "data/maintenance/state.json");

let doc;
try {
  doc = contracts.maintenanceStateSchema.parse(
    JSON.parse(readFileSync(statePath, "utf8")),
  );
} catch (err) {
  if (err?.code === "ENOENT") {
    doc = contracts.createDefaultMaintenanceState();
  } else {
    throw err;
  }
}

for (const s of scopesArg) {
  doc.scopes[s] = mode === "on";
}
doc.updatedAt = new Date().toISOString();

renderMaintenanceOverlay({ state: doc, statePath, persistState: true });