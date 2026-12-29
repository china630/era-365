import {
  buildMaintenanceOverlay,
  createDefaultMaintenanceState,
  emitTraefikMaintenanceYaml,
  parseTraefikDynamicRouters,
  TRAEFIK_IDLE_MAINTENANCE_OVERLAY_YAML,
} from "@era/contracts";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const clinicRule =
  "Host(`clinic.era-365.online`) || HostRegexp(`^[0-9]{6}\\\\.clinic\\\\.era-365\\\\.online$`)";

describe("maintenance overlay (contracts)", () => {
  const baseRouters = {
    clinic: { rule: clinicRule, service: "clinic" },
    "site-apex": { rule: "Host(`era-365.online`)", service: "orchestrator-web" },
    "site-www": { rule: "Host(`www.era-365.online`)", service: "noop" },
    "orchestrator-app": { rule: "Host(`app.era-365.online`)", service: "orchestrator-web" },
  };

  it("emits comment-only idle overlay when all scopes are off (Traefik 2.10.7)", () => {
    const state = createDefaultMaintenanceState();
    const yaml = emitTraefikMaintenanceYaml(
      buildMaintenanceOverlay(state, baseRouters),
    );
    expect(yaml).toBe(TRAEFIK_IDLE_MAINTENANCE_OVERLAY_YAML);
    expect(yaml).not.toMatch(/^http:/m);
  });

  it("parentheses bypass rule so || host rules do not leak to apex hosts", () => {
    const state = createDefaultMaintenanceState();
    state.scopes.clinic = true;
    const overlay = buildMaintenanceOverlay(state, baseRouters);
    const bypass = overlay.http.routers["clinic-maint-bypass"];
    expect(bypass).toBeDefined();
    expect(String(bypass!.rule)).toBe(
      `(${clinicRule}) && HeadersRegexp(\`Cookie\`, \`.*era_maint_bypass=[^;]+\`)`,
    );
    expect(bypass!.service).toBe("clinic");
  });

  it("uses backend service from dynamic.yml for global routers", () => {
    const state = createDefaultMaintenanceState();
    state.scopes.global = true;
    const overlay = buildMaintenanceOverlay(state, baseRouters);
    expect(overlay.http.routers["site-apex-maint-bypass"]!.service).toBe(
      "orchestrator-web",
    );
    expect(overlay.http.routers["site-www-maint-bypass"]!.service).toBe(
      "orchestrator-web",
    );
  });

  it("parseTraefikDynamicRouters reads repo dynamic.yml", () => {
    const root = join(__dirname, "../../../../..");
    const yamlPath = join(root, "traefik/dynamic/dynamic.yml");
    const routers = parseTraefikDynamicRouters(readFileSync(yamlPath, "utf8"));
    expect(routers["tablet-apps"]!.rule).toBe(
      "Host(`app.era-365.online`) && PathPrefix(`/tablet-apps`)",
    );
    expect(routers["site-apex"]!.service).toBe("orchestrator-web");
  });
});