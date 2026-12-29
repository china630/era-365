#!/usr/bin/env npx tsx
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  MAINTENANCE_SCOPE_IDS,
  maintenanceStateSchema,
  createDefaultMaintenanceState,
  buildMaintenanceOverlay,
  emitTraefikMaintenanceYaml,
} from "../../packages/era-contracts/src/maintenance";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

function readBaseRouterRules(): Record<string, string> {
  const basePath = path.join(REPO_ROOT, "traefik/dynamic/dynamic.yml");
  const text = fs.readFileSync(basePath, "utf8");
  const rules: Record<string, string> = {};
  const re = /^    ([a-z0-9-]+):\n(?:.*\n)*?      rule: (.+)$/gm;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    rules[match[1]!] = match[2]!.trim();
  }
  return rules;
}

export function loadMaintenanceState(statePath: string) {
  if (!fs.existsSync(statePath)) {
    return createDefaultMaintenanceState();
  }
  const raw = JSON.parse(fs.readFileSync(statePath, "utf8"));
  return maintenanceStateSchema.parse(raw);
}

export function renderMaintenanceOverlay(opts?: {
  statePath?: string;
  outPath?: string;
}) {
  const statePath =
    opts?.statePath ??
    process.env.MAINTENANCE_STATE_PATH ??
    path.join(REPO_ROOT, "data/maintenance/state.json");
  const outPath =
    opts?.outPath ?? path.join(REPO_ROOT, "traefik/dynamic/maintenance-overlay.yml");
  const state = loadMaintenanceState(statePath);
  const overlay = buildMaintenanceOverlay(state, readBaseRouterRules());
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, emitTraefikMaintenanceYaml(overlay), "utf8");
  return { state, overlay };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { state } = renderMaintenanceOverlay({
    statePath: process.argv[2],
  });
  const enabled = MAINTENANCE_SCOPE_IDS.filter((id) => state.scopes[id]);
  process.stdout.write(
    `maintenance overlay written; enabled scopes: ${enabled.join(", ") || "none"}\n`,
  );
}