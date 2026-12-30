/**
 * SHARED request-tenant entrypoints (source contracts + bridge guard).
 * Runtime two-org Postgres: `src/__tests__/integration/hotel-shared-tenant.integration.spec.ts` (`npm run test:integration`).
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { HttpException } from "@nestjs/common";

const repoRoot = path.resolve(__dirname, "../..");
const bridgePath = path.join(repoRoot, "era-hotel-pms/nest/bridge.ts");

describe("hotel SHARED tenant Nest entrypoints", () => {
  it("nest-request-tenant guard enforces hotel with zero violations", () => {
    const out = execSync("node scripts/check-nest-request-tenant.mjs 2>&1", {
      cwd: repoRoot,
      encoding: "utf8",
    });
    const line = out.split("\n").find((l) => l.includes("era-hotel-pms"));
    expect(line).toBeDefined();
    expect(line).toMatch(/era-hotel-pms \[enforce\]: total=0/);
  });

  it("bridge does not swallow non-401 guard errors into tenant bypass", () => {
    const text = fs.readFileSync(bridgePath, "utf8");
    expect(text).not.toMatch(/catch\s*\{[^}]*return\s+fn\s*\(\)/s);
    expect(text).toContain("isStaffGuardUnauthorized");
  });

  it("auth refresh uses public http wrapper (kit binds tenant from refresh JWT)", () => {
    const refreshPath = path.join(
      repoRoot,
      "era-hotel-pms/nest/native/controllers/auth_refresh.ts",
    );
    const text = fs.readFileSync(refreshPath, "utf8");
    expect(text).toContain("withHotelPublicHttp");
    expect(text).not.toContain("runWithStaffTenantIfPresent");
    expect(text).toContain("handleSatelliteStaffRefreshRequest");
  });

  it("auth login enters tenant after authenticateUnifiedIndustryStaffLogin", () => {
    const loginPath = path.join(repoRoot, "era-hotel-pms/nest/native/controllers/auth_login.ts");
    const text = fs.readFileSync(loginPath, "utf8");
    expect(text).toContain("runInSatelliteTenant");
    expect(text).toContain("authenticateUnifiedIndustryStaffLogin");
  });

  it("clinic procedure-validate integration sends organizationId", () => {
    const procPath = path.join(
      repoRoot,
      "era-hotel-pms/src/lib/integration/clinic-procedure-validate.ts",
    );
    const text = fs.readFileSync(procPath, "utf8");
    expect(text).toContain("organizationId: input.organizationId");
  });

  it("withHotelStaffHttp rejects missing session with 401", async () => {
    const { withHotelStaffHttp } = await import("../nest/bridge");
    const req = { originalUrl: "/api/spa/places", url: "/api/spa/places", headers: {} };
    await expect(
      withHotelStaffHttp(req as never, async () => ({ ok: true })),
    ).rejects.toBeInstanceOf(HttpException);
  });
});