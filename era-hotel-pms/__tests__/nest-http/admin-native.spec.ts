import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { HttpException, UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { HotelStaffGuard } from "../../nest/native/guards/staff.guard";
import { PlacementFreezeGuard } from "../../nest/native/guards/placement-freeze.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";
import { HOTEL_SESSION_KEY } from "../../nest/native/session";

jest.mock("@/lib/auth/platform-super-admin", () => ({
  isPlatformSuperAdminUser: (user: { login?: string | null }) => user.login === "ops",
}));

jest.mock("@/lib/services/yield-pricing.service", () => ({
  listYieldRules: jest.fn(async () => [{ id: "rule-1" }]),
  createYieldRule: jest.fn(async (input: { minOccupancyPct: number }) => ({ id: "rule-1", ...input })),
}));

jest.mock("@/lib/services/ops-wipe.service", () => ({
  countOpsWipe: jest.fn(async () => ({ stays: 0 })),
  runOpsWipe: jest.fn(async () => ({ stays: 1 })),
}));

jest.mock("@/lib/satellite-audit", () => ({
  recordHotelAudit: jest.fn(async () => undefined),
}));

import { createYieldRule, listYieldRules } from "@/lib/services/yield-pricing.service";
import { countOpsWipe, runOpsWipe } from "@/lib/services/ops-wipe.service";
import { AdminYieldRulesController } from "../../nest/native/controllers/admin_yield-rules";
import { AdminOpsWipeController } from "../../nest/native/controllers/admin_ops-wipe";
import { AdminContractPricingController } from "../../nest/native/controllers/admin_contract-pricing";
import { AdminReportsEmailCronController } from "../../nest/native/controllers/admin_reports_email-cron";

const ORG = "11111111-1111-4111-8111-111111111111";

const owner = {
  sub: "user-1",
  organizationId: ORG,
  login: "desk",
  email: "desk@example.test",
  role: "FRONT_DESK",
  permissions: [] as string[],
  isOwner: true,
};

const clerk = { ...owner, isOwner: false, permissions: [] as string[] };
const ops = { ...owner, login: "ops", role: "BUSINESS_OWNER", isOwner: true };

function httpReq(init?: { body?: unknown; url?: string }) {
  const url = init?.url ?? "/api/admin/yield-rules";
  return {
    body: init?.body,
    params: {},
    url,
    originalUrl: url,
    headers: {},
    get() {
      return undefined;
    },
  };
}

async function asHttp(run: () => Promise<unknown>) {
  try {
    return { status: 200, body: await run() };
  } catch (err) {
    let status = 0;
    let body: unknown;
    const res = {
      headersSent: false,
      status(code: number) {
        status = code;
        return this;
      },
      json(data: unknown) {
        body = data;
        return this;
      },
    };
    new HotelExceptionFilter().catch(err, { switchToHttp: () => ({ getResponse: () => res }) } as never);
    return { status, body };
  }
}

function guardContext(init: { method?: string; url: string; headers?: Record<string, string>; sessionOrg?: string }) {
  const headers = Object.fromEntries(
    Object.entries(init.headers ?? {}).map(([key, value]) => [key.toLowerCase(), value]),
  );
  const req = {
    method: init.method ?? "POST",
    url: init.url,
    originalUrl: init.url,
    headers,
    get(name: string) {
      return headers[name.toLowerCase()];
    },
    [HOTEL_SESSION_KEY]: init.sessionOrg ? { organizationId: init.sessionOrg } : undefined,
  };
  return { switchToHttp: () => ({ getRequest: () => req }) };
}

describe("native admin controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("keeps staff admin routes on the staff guard and leaves public and cron kinds", () => {
    expect(hotelAuthKind("/api/admin/yield-rules")).toBe("staff");
    expect(hotelAuthKind("/api/admin/ops-wipe")).toBe("staff");
    expect(hotelAuthKind("/api/admin/contract-pricing")).toBe("public");
    expect(hotelAuthKind("/api/admin/contract-pricing/row-1")).toBe("public");
    expect(hotelAuthKind("/api/admin/reports/email-cron")).toBe("cron-secret");
    const files = fs.readdirSync(controllerDir).filter((name) => name.startsWith("admin") && name.endsWith(".ts"));
    expect(files).toHaveLength(45);
    const unguarded = new Set([
      "admin_contract-pricing.ts",
      "admin_contract-pricing__id.ts",
      "admin_reports_email-cron.ts",
    ]);
    for (const name of files) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain("@Res(");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("from 'next/");
      expect(source).not.toContain("getSatelliteSession");
      if (unguarded.has(name)) {
        expect(source).not.toContain("HotelStaffGuard");
      } else {
        expect(source).toContain("@UseGuards(HotelStaffGuard)");
        expect(source).toContain("withHotelTenant");
      }
    }
    const wipe = fs.readFileSync(path.join(controllerDir, "admin_ops-wipe.ts"), "utf8");
    expect(wipe).toContain("superAdminSession(session)");
    const yieldSource = fs.readFileSync(path.join(controllerDir, "admin_yield-rules.ts"), "utf8");
    expect(yieldSource).toMatch(/@Post\("api\/admin\/yield-rules"\)\s+@HttpCode\(201\)/);
  });

  it("returns 401 without a staff credential and 423 on a frozen admin write", async () => {
    const access = new ApiAccessGuard();
    expect(() => access.canActivate(guardContext({ url: "/api/admin/yield-rules" }) as never)).toThrow(
      UnauthorizedException,
    );
    expect(
      access.canActivate(
        guardContext({ url: "/api/admin/contract-pricing", method: "GET" }) as never,
      ),
    ).toBe(true);
    expect(() => access.canActivate(guardContext({ url: "/api/admin/reports/email-cron" }) as never)).toThrow(
      UnauthorizedException,
    );
    expect(
      access.canActivate(
        guardContext({ url: "/api/admin/reports/email-cron?secret=present", method: "POST" }) as never,
      ),
    ).toBe(true);
    await expect(
      new HotelStaffGuard().canActivate({
        switchToHttp: () => ({ getRequest: () => ({ headers: {}, get: () => undefined }) }),
      } as never),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const previous = process.env.ERA_PLACEMENT_FROZEN_ORG_IDS;
    process.env.ERA_PLACEMENT_FROZEN_ORG_IDS = ORG;
    try {
      const freeze = new PlacementFreezeGuard();
      try {
        freeze.canActivate(guardContext({ url: "/api/admin/yield-rules", method: "POST", sessionOrg: ORG }) as never);
        throw new Error("expected 423");
      } catch (err) {
        if (err instanceof Error && err.message === "expected 423") throw err;
        const http = err as HttpException;
        expect(http.getStatus()).toBe(423);
        expect(http.getResponse()).toEqual({ error: "Organization frozen for placement hop" });
      }
    } finally {
      if (previous === undefined) delete process.env.ERA_PLACEMENT_FROZEN_ORG_IDS;
      else process.env.ERA_PLACEMENT_FROZEN_ORG_IDS = previous;
    }
  });

  it("lists yield rules for an owner and refuses a clerk", async () => {
    const api = new AdminYieldRulesController();
    const ok = await asHttp(() => api.get_0(httpReq() as never, owner as never));
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual([{ id: "rule-1" }]);
    expect(listYieldRules).toHaveBeenCalled();

    const denied = await asHttp(() => api.get_0(httpReq() as never, clerk as never));
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({ error: "Forbidden: insufficient permissions" });
  });

  it("creates a yield rule, rejects a bad body, and refuses a clerk", async () => {
    const api = new AdminYieldRulesController();
    const denied = await asHttp(() => api.post_1(httpReq({ body: {} }) as never, clerk as never));
    expect(denied.status).toBe(403);
    expect(createYieldRule).not.toHaveBeenCalled();

    const invalid = await asHttp(() => api.post_1(httpReq({ body: {} }) as never, owner as never));
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual(expect.objectContaining({ error: expect.any(String) }));
    expect(createYieldRule).not.toHaveBeenCalled();

    const created = await asHttp(() =>
      api.post_1(httpReq({ body: { minOccupancyPct: 80, rateAdjustment: 5 } }) as never, owner as never),
    );
    expect(created.body).toEqual(expect.objectContaining({ id: "rule-1", minOccupancyPct: 80, rateAdjustment: 5 }));
    expect(createYieldRule).toHaveBeenCalledWith(
      expect.objectContaining({ minOccupancyPct: 80, rateAdjustment: 5, propertyCode: "DEFAULT" }),
    );
  });

  it("passes the staff session into ops-wipe and refuses a non-super-admin", async () => {
    const api = new AdminOpsWipeController();
    const denied = await asHttp(() => api.get_0(owner as never));
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({ error: "Forbidden: platform super admin only" });
    expect(countOpsWipe).not.toHaveBeenCalled();

    const counted = await asHttp(() => api.get_0(ops as never));
    expect(counted.body).toEqual({ organizationId: ORG, counts: { stays: 0 } });
    expect(countOpsWipe).toHaveBeenCalledWith(ORG);

    const wiped = await asHttp(() =>
      api.post_1(
        httpReq({
          url: "/api/admin/ops-wipe",
          body: { organizationId: ORG, confirmPhrase: "WIPE" },
        }) as never,
        ops as never,
      ),
    );
    expect(wiped.body).toEqual(expect.objectContaining({ organizationId: ORG, deleted: { stays: 1 } }));
    expect(runOpsWipe).toHaveBeenCalledWith(ORG, undefined);

    const bad = await asHttp(() => api.post_1(httpReq({ body: {} }) as never, ops as never));
    expect(bad.status).toBe(400);
  });

  it("keeps retired contract pricing at 410 and rejects a bad email-cron secret", async () => {
    const pricing = new AdminContractPricingController();
    const retired = await asHttp(() => pricing.get_0(httpReq({ url: "/api/admin/contract-pricing" }) as never));
    expect(retired.status).toBe(410);
    expect(retired.body).toEqual({ error: "Contract pricing API retired", hint: "use SalesContract" });

    const cron = new AdminReportsEmailCronController();
    const previous = process.env.HOTEL_EMAIL_CRON_SECRET;
    const secret = crypto.randomBytes(8).toString("hex");
    process.env.HOTEL_EMAIL_CRON_SECRET = secret;
    try {
      const missing = await asHttp(() => cron.post_0(httpReq({ url: "/api/admin/reports/email-cron" }) as never));
      expect(missing.status).toBe(401);
      expect(missing.body).toEqual({ error: "Unauthorized" });

      const accepted = await asHttp(() =>
        cron.post_0(httpReq({ url: `/api/admin/reports/email-cron?secret=${secret}` }) as never),
      );
      expect(accepted.status).toBe(200);
      expect(accepted.body).toEqual(expect.objectContaining({ ok: true, skipped: true }));
    } finally {
      if (previous === undefined) delete process.env.HOTEL_EMAIL_CRON_SECRET;
      else process.env.HOTEL_EMAIL_CRON_SECRET = previous;
    }
  });
});
