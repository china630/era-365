/**
 * Traefik v2.10 file provider must accept idle maintenance-overlay.yml (maintenance off).
 */
import { execSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);

function dockerUsable() {
  const r = spawnSync("docker", ["info"], { stdio: "ignore" });
  return r.status === 0;
}

function loadContractsMaintenance() {
  return require(
    resolve(ROOT, "packages/era-contracts/dist/maintenance/index.js"),
  );
}

test("idle maintenance overlay loads under Traefik v2.10 file provider", async (t) => {
  if (!dockerUsable()) {
    t.skip("docker not available");
    return;
  }

  const contracts = loadContractsMaintenance();
  const routers = contracts.parseTraefikDynamicRouters(
    readFileSync(join(ROOT, "traefik/dynamic/dynamic.yml"), "utf8"),
  );
  const idleYaml = contracts.emitTraefikMaintenanceYaml(
    contracts.buildMaintenanceOverlay(
      contracts.createDefaultMaintenanceState(),
      routers,
    ),
  );
  assert.equal(idleYaml, contracts.TRAEFIK_IDLE_MAINTENANCE_OVERLAY_YAML);

  const dynamicDir = mkdtempSync(join(tmpdir(), "era-traefik-dynamic-"));
  writeFileSync(join(dynamicDir, "maintenance-overlay.yml"), idleYaml);
  writeFileSync(
    join(dynamicDir, "dynamic.yml"),
    readFileSync(join(ROOT, "traefik/dynamic/dynamic.yml")),
  );

  const name = `era-traefik-270-${process.pid}`;
  try {
    execSync(
      [
        "docker run -d",
        `--name ${name}`,
        `-v ${dynamicDir}:/etc/traefik/dynamic:ro`,
        "traefik:v2.10",
        "--providers.file.directory=/etc/traefik/dynamic",
        "--providers.file.watch=false",
        "--entrypoints.web.address=:80",
        "--ping=true",
        "--ping.entryPoint=web",
        "--log.level=WARN",
      ].join(" "),
      { stdio: "pipe" },
    );

    let loaded = false;
    for (let i = 0; i < 30; i++) {
      const running = execSync(`docker inspect -f '{{.State.Running}}' ${name}`, {
        encoding: "utf8",
      }).trim();
      const logs = execSync(`docker logs ${name} 2>&1`, { encoding: "utf8" });
      if (running !== "true") {
        throw new Error(`Traefik exited early:\n${logs}`);
      }
      if (/error while building configuration/i.test(logs)) {
        throw new Error(`Traefik config error:\n${logs}`);
      }
      if (logs.includes("Configuration loaded")) {
        loaded = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    assert.equal(loaded, true, "Traefik did not load file provider config in time");

    execSync(
      `docker run --rm --network container:${name} curlimages/curl:8.5.0 -sf http://127.0.0.1/ping`,
      { stdio: "pipe" },
    );
  } finally {
    try {
      execSync(`docker rm -f ${name}`, { stdio: "ignore" });
    } catch {
      /* ignore */
    }
  }
});