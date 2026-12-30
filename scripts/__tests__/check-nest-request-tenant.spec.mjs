/**
 * Unit tests for Nest request-tenant guard.
 * Run: node --test scripts/__tests__/check-nest-request-tenant.spec.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runBridgeTenantBindCheck } from "../check-bridge-tenant-bind.mjs";
import {
  buildStrictTenantCalleeRe,
  extractHandlers,
  handlerHasStrictTenancy,
  handlerPostLoginGap,
  isNestScanFile,
  loadSatelliteConfig,
  runCheck,
  scanSatellite,
} from "../check-nest-request-tenant.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const HOTEL_AUTH_LOGIN_GAP = `
@Controller()
export class AuthLoginController {
  @Post("api/auth/login")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
      const auth = await authenticateUnifiedIndustryStaffLogin({ prisma });
      if (!auth.ok) throw new Error("bad");
      await completeStaffLoginAfterAuth(auth.user.id, auth.organizationId);
    });
  }
}
`;

const FNB_AUTH_LOGIN_OK = `
@Controller()
export class AuthLoginController {
  @Post("api/auth/login")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    const auth = await authenticateUnifiedIndustryStaffLogin({ prisma });
    if (!auth.ok) return;
    return runInSatelliteTenant(auth.organizationId, async () => {
      await findUserWithRoleById(auth.user.id);
    });
  }
}
`;

const HOTEL_WITH_TENANT = `
@Controller()
@UseGuards(HotelStaffGuard)
export class RoomsController {
  @Get("api/rooms")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      return listRoomsMaster();
    });
  }
}
`;

describe("extractHandlers", () => {
  it("detects post-login gap on hotel auth_login pattern", () => {
    const handlers = extractHandlers(HOTEL_AUTH_LOGIN_GAP);
    assert.equal(handlers.length, 1);
    assert.equal(handlerPostLoginGap(handlers[0].body), true);
  });

  it("accepts F&B explicit runInSatelliteTenant after auth", () => {
    const handlers = extractHandlers(FNB_AUTH_LOGIN_OK);
    assert.equal(handlerPostLoginGap(handlers[0].body), false);
  });

  it("accepts withHotelTenant in handler body", () => {
    const handlers = extractHandlers(HOTEL_WITH_TENANT);
    assert.equal(
      handlerHasStrictTenancy(handlers[0].body, buildStrictTenantCalleeRe(["withHotelTenant"])),
      true,
    );
  });
});

describe("isNestScanFile", () => {
  it("includes @Controller files outside controllers/", () => {
    const rel = "era-clinic/nest/guest-care-routes.ts";
    const text = `@Controller()\nexport class GuestCareController {}`;
    assert.equal(isNestScanFile(rel, text), true);
  });

  it("includes generated register(http) modules", () => {
    const rel = "era-crm/nest/generated/auth_login.ts";
    const text = `export function register(http) { http.post("/api/auth/login", async () => {}); }`;
    assert.equal(isNestScanFile(rel, text), true);
  });
});

describe("scanSatellite enforce", () => {
  it("fails enforced satellite when post-login gap is present", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "era-nest-enforce-"));
    const sat = "era-sample";
    const satRoot = path.join(tmp, sat);
    fs.mkdirSync(path.join(satRoot, "nest", "native", "controllers"), { recursive: true });
    fs.writeFileSync(path.join(satRoot, "nest", "native", "controllers", "auth_login.ts"), HOTEL_AUTH_LOGIN_GAP);
    const cfgDir = path.join(tmp, "cfg");
    fs.mkdirSync(cfgDir);
    fs.writeFileSync(path.join(cfgDir, `${sat}.json`), JSON.stringify({ enforce: true, backgroundJobs: [] }));
    fs.writeFileSync(path.join(cfgDir, "allow.txt"), "# none\n");

    const result = scanSatellite(sat, {
      root: tmp,
      config: {
        enforce: true,
        allowlistPath: path.join(cfgDir, "allow.txt"),
        strictTenantWrappers: [],
        backgroundJobExclude: new Set(),
        backgroundJobs: [],
      },
    });
    assert.ok(result.counts.postLoginGap >= 1);
    assert.ok(result.errors.length >= 1);
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});

describe("repo integration", () => {
  it("F&B enrolled satellite passes", () => {
    const outcome = runCheck({ root: repoRoot });
    const fnb = outcome.results.find((r) => r.satelliteDir === "era-fnb-pos");
    assert.ok(fnb);
    assert.equal(fnb.enforce, true);
    assert.equal(fnb.total, 0);
    assert.equal(outcome.ok, true);
  });

  it("real hotel auth_login fixture is post-login gap", () => {
    const text = fs.readFileSync(
      path.join(repoRoot, "era-hotel-pms/nest/native/controllers/auth_login.ts"),
      "utf8",
    );
    const post = extractHandlers(text).find((h) => h.route === "api/auth/login");
    assert.ok(post);
    assert.equal(handlerPostLoginGap(post.body), true);
  });

  it("bridge tenant bind gate passes on repo", () => {
    const { ok } = runBridgeTenantBindCheck({ root: repoRoot });
    assert.equal(ok, true);
  });

  it("loads F&B enroll config", () => {
    const cfg = loadSatelliteConfig("era-fnb-pos");
    assert.equal(cfg.enforce, true);
    assert.ok(cfg.allowlistPath);
  });
});