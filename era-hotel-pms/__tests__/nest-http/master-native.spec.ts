import fs from "node:fs";
import path from "node:path";
import { HttpException, UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { HotelStaffGuard } from "../../nest/native/guards/staff.guard";
import { PlacementFreezeGuard } from "../../nest/native/guards/placement-freeze.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";
import { HOTEL_SESSION_KEY } from "../../nest/native/session";

jest.mock("@/lib/services/master-data.service", () => ({
  listBedTypes: jest.fn(async () => [{ id: "bed-1", code: "K" }]),
  createBedType: jest.fn(async (input: { code: string; name: string }) => ({ id: "bed-1", ...input })),
}));

import { createBedType, listBedTypes } from "@/lib/services/master-data.service";
import { MasterBedTypesController } from "../../nest/native/controllers/master_bed-types";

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

function httpReq(init?: { body?: unknown; url?: string }) {
  const url = init?.url ?? "/api/master/bed-types";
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

describe("native master-data controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("keeps master, hotel profile, and payment-method routes on the staff guard", () => {
    expect(hotelAuthKind("/api/master/bed-types")).toBe("staff");
    expect(hotelAuthKind("/api/hotel/profile")).toBe("staff");
    expect(hotelAuthKind("/api/hotel/profile/logo")).toBe("staff");
    expect(hotelAuthKind("/api/payment-methods")).toBe("staff");
    expect(hotelAuthKind("/api/hotel/mrz-scan-status")).toBe("staff");
    const files = fs
      .readdirSync(controllerDir)
      .filter((name) => name.startsWith("master") || name.startsWith("hotel") || name === "payment-methods.ts");
    expect(files).toHaveLength(25);
    for (const name of files) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("from 'next/");
      expect(source).not.toContain("getSatelliteSession");
      expect(source).toContain("@UseGuards(HotelStaffGuard)");
      expect(source).toContain("withHotelTenant");
      if (name === "hotel_profile_logo.ts") {
        expect(source).toContain("@Res(");
        expect(source).toContain("sendBytes(");
        expect(source).toContain("'Cache-Control': 'no-store'");
      } else {
        expect(source).not.toContain("sendBytes(");
      }
    }
    const beds = fs.readFileSync(path.join(controllerDir, "master_bed-types.ts"), "utf8");
    expect(beds).toMatch(/@Post\("api\/master\/bed-types"\)\s*@HttpCode\(201\)/);
    const logo = fs.readFileSync(path.join(controllerDir, "hotel_profile_logo.ts"), "utf8");
    expect(logo).toMatch(/@Post\("api\/hotel\/profile\/logo"\)\s*@HttpCode\(201\)/);
  });

  it("returns 401 without a staff credential and 423 on a frozen master write", async () => {
    const access = new ApiAccessGuard();
    expect(() => access.canActivate(guardContext({ url: "/api/master/bed-types", method: "GET" }) as never)).toThrow(
      UnauthorizedException,
    );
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
        freeze.canActivate(guardContext({ url: "/api/master/bed-types", method: "POST", sessionOrg: ORG }) as never);
        throw new Error("expected 423");
      } catch (err) {
        if (err instanceof Error && err.message === "expected 423") throw err;
        const http = err as HttpException;
        expect(http.getStatus()).toBe(423);
        expect(http.getResponse()).toEqual({ error: "Organization frozen for placement hop" });
      }
      expect(
        freeze.canActivate(guardContext({ url: "/api/master/bed-types", method: "GET", sessionOrg: ORG }) as never),
      ).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.ERA_PLACEMENT_FROZEN_ORG_IDS;
      else process.env.ERA_PLACEMENT_FROZEN_ORG_IDS = previous;
    }
  });

  it("lists bed types for an owner and refuses a clerk", async () => {
    const api = new MasterBedTypesController();
    const ok = await asHttp(() => api.get_0(httpReq() as never, owner as never));
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual([{ id: "bed-1", code: "K" }]);
    expect(listBedTypes).toHaveBeenCalled();

    const denied = await asHttp(() => api.get_0(httpReq() as never, clerk as never));
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({ error: "Forbidden: insufficient permissions" });
  });

  it("rejects an empty bed-type write before the service runs", async () => {
    const api = new MasterBedTypesController();
    const denied = await asHttp(() => api.post_1(httpReq({ body: {} }) as never, clerk as never));
    expect(denied.status).toBe(403);
    expect(createBedType).not.toHaveBeenCalled();

    const invalid = await asHttp(() => api.post_1(httpReq({ body: {} }) as never, owner as never));
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual(expect.objectContaining({ error: expect.any(String) }));
    expect(createBedType).not.toHaveBeenCalled();
  });
});
