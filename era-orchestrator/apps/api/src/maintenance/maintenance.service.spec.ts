import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { MaintenanceService } from "./maintenance.service";
import { createDefaultMaintenanceState } from "@era/contracts";

describe("MaintenanceService", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "era-maint-"));
    process.env.MAINTENANCE_STATE_PATH = join(dir, "state.json");
    process.env.MAINTENANCE_OVERLAY_PATH = join(dir, "overlay.yml");
    process.env.MAINTENANCE_TRAEFIK_DYNAMIC_PATH = join(
      __dirname,
      "../../../../../traefik/dynamic/dynamic.yml",
    );
    process.env.MAINTENANCE_BYPASS_SECRET = "spec-secret";
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  afterAll(() => {
    delete process.env.MAINTENANCE_STATE_PATH;
    delete process.env.MAINTENANCE_OVERLAY_PATH;
    delete process.env.MAINTENANCE_BYPASS_SECRET;
    delete process.env.MAINTENANCE_TRAEFIK_DYNAMIC_PATH;
  });

  it("persists toggles and writes traefik overlay", () => {
    const svc = new MaintenanceService();
    const base = createDefaultMaintenanceState();
    svc.updateFromAdmin(
      {
        scopes: { clinic: true },
        message: { az: "a", ru: "r", en: "e" },
        estimatedEndAt: null,
      },
      "admin-1",
    );
    const reread = svc.readState();
    expect(reread.scopes.clinic).toBe(true);
    expect(reread.message.en).toBe("e");
    const overlay = readFileSync(join(dir, "overlay.yml"), "utf8");
    expect(overlay).toContain("clinic-maint:");
    expect(overlay).toContain("era-maintenance");
    expect(overlay).toMatch(/rule: "\(Host\(`clinic\.era-365\.online`\) \|\|/);
    expect(base.scopes.global).toBe(false);
  });

  it("issues bypass cookie for admin", () => {
    const svc = new MaintenanceService();
    const c = svc.issueBypassCookie("admin-9");
    expect(c.name).toBe("era_maint_bypass");
    expect(c.value).toMatch(/admin-9\|\d+\.[a-f0-9]+/);
    expect(c.maxAge).toBe(12 * 60 * 60);
  });
});