#!/usr/bin/env node
/**
 * Render maintenance-overlay.yml from state JSON + traefik/dynamic/dynamic.yml.
 * Uses compiled @era/contracts (run scripts/ci-build-packages.sh on the host first).
 */
import { readFileSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

export const REPO_ROOT = process.env.MAINTENANCE_REPO_ROOT?.trim()
  ? resolve(process.env.MAINTENANCE_REPO_ROOT)
  : resolve(__dirname, "../..");

function contractsMaintenance() {
  const entry =
    process.env.ERA_CONTRACTS_MAINTENANCE_ENTRY?.trim() ??
    resolve(REPO_ROOT, "packages/era-contracts/dist/maintenance/index.js");
  return require(entry);
}

function atomicWrite(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp.${process.pid}`;
  writeFileSync(tmp, content, "utf8");
  renameSync(tmp, path);
}

function readStateFile(statePath, contracts) {
  try {
    const raw = readFileSync(statePath, "utf8");
    return contracts.maintenanceStateSchema.parse(JSON.parse(raw));
  } catch (err) {
    if (err?.code === "ENOENT") {
      return contracts.createDefaultMaintenanceState();
    }
    throw err;
  }
}

/**
 * @param {object} [opts]
 * @param {string} [opts.statePath]
 * @param {object} [opts.state]
 * @param {boolean} [opts.persistState]
 * @param {string} [opts.dynamicPath]
 * @param {string} [opts.outPath]
 */
export function renderMaintenanceOverlay(opts = {}) {
  const contracts = contractsMaintenance();
  const {
    MAINTENANCE_SCOPE_IDS,
    buildMaintenanceOverlay,
    emitTraefikMaintenanceYaml,
    parseTraefikDynamicRouters,
  } = contracts;

  const statePath =
    opts.statePath ??
    process.env.MAINTENANCE_STATE_PATH ??
    resolve(REPO_ROOT, "data/maintenance/state.json");
  const dynamicPath =
    opts.dynamicPath ??
    process.env.MAINTENANCE_TRAEFIK_DYNAMIC_PATH ??
    resolve(REPO_ROOT, "traefik/dynamic/dynamic.yml");
  const outPath =
    opts.outPath ??
    process.env.MAINTENANCE_OVERLAY_PATH ??
    resolve(REPO_ROOT, "traefik/dynamic/maintenance-overlay.yml");

  const state = opts.state ?? readStateFile(statePath, contracts);
  const baseRouters = parseTraefikDynamicRouters(
    readFileSync(dynamicPath, "utf8"),
  );
  const yaml = emitTraefikMaintenanceYaml(
    buildMaintenanceOverlay(state, baseRouters),
  );
  atomicWrite(outPath, yaml);
  if (opts.persistState) {
    atomicWrite(statePath, `${JSON.stringify(state, null, 2)}\n`);
  }
  return { state, outPath };
}

const isMain =
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const contracts = contractsMaintenance();
  const statePathArg = process.argv[2];
  const { state } = renderMaintenanceOverlay(
    statePathArg ? { statePath: resolve(statePathArg) } : {},
  );
  const enabled = contracts.MAINTENANCE_SCOPE_IDS.filter((id) => state.scopes[id]);
  process.stdout.write(
    `maintenance overlay written; enabled scopes: ${enabled.join(", ") || "none"}\n`,
  );
}