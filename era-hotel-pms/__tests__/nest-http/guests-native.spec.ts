import fs from "node:fs";
import path from "node:path";
import { HttpException, UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { HotelStaffGuard } from "../../nest/native/guards/staff.guard";
import { PlacementFreezeGuard } from "../../nest/native/guards/placement-freeze.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";
import { HOTEL_SESSION_KEY } from "../../nest/native/session";

jest.mock("@/lib/services/guest.service", () => ({
  createGuest: jest.fn(async (input: { globalPersonId?: string | null }) => ({
    id: "guest-1",
    globalPersonId: input.globalPersonId ?? null,
  })),
  listGuests: jest.fn(async () => ({ items: [{ id: "guest-1" }], total: 1 })),
}));

import { createGuest, listGuests } from "@/lib/services/guest.service";
import { GuestsController } from "../../nest/native/controllers/guests";
import { staffCookieHeader } from "./staff-cookie";

const ORG = "11111111-1111-4111-8111-111111111111";
const PERSON = "person-1";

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
  const url = init?.url ?? "/api/guests";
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

describe("native guest controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("keeps guest routes on the staff auth kind and the staff guard", () => {
    expect(hotelAuthKind("/api/guests")).toBe("staff");
    expect(hotelAuthKind("/api/guests/guest-1/full")).toBe("staff");
    expect(hotelAuthKind("/api/guests/mrz-match")).toBe("staff");
    const files = fs.readdirSync(controllerDir).filter((name) => name.startsWith("guests") && name.endsWith(".ts"));
    expect(files).toHaveLength(32);
    for (const name of files) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).toContain("@UseGuards(HotelStaffGuard)");
      expect(source).toContain("withHotelTenant");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain("@Res(");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("from 'next/");
    }
  });

  it("returns 401 without a staff credential and 423 on a frozen write", async () => {
    const access = new ApiAccessGuard();
    expect(() => access.canActivate(guardContext({ url: "/api/guests" }) as never)).toThrow(UnauthorizedException);
    expect(
      access.canActivate(
        guardContext({ url: "/api/guests", method: "GET", headers: { cookie: staffCookieHeader() } }) as never,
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
        freeze.canActivate(guardContext({ url: "/api/guests", method: "POST", sessionOrg: ORG }) as never);
        throw new Error("expected 423");
      } catch (err) {
        if (err instanceof Error && err.message === "expected 423") throw err;
        const http = err as HttpException;
        expect(http.getStatus()).toBe(423);
        expect(http.getResponse()).toEqual({ error: "Organization frozen for placement hop" });
      }
      expect(freeze.canActivate(guardContext({ url: "/api/guests", method: "GET", sessionOrg: ORG }) as never)).toBe(
        true,
      );
    } finally {
      if (previous === undefined) delete process.env.ERA_PLACEMENT_FROZEN_ORG_IDS;
      else process.env.ERA_PLACEMENT_FROZEN_ORG_IDS = previous;
    }
  });

  it("lists guests for a reader and refuses a clerk", async () => {
    const api = new GuestsController();
    const ok = await asHttp(() => api.get_0(httpReq({ url: "/api/guests?q=ada" }) as never, owner as never));
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ items: [{ id: "guest-1" }], total: 1 });
    expect(listGuests).toHaveBeenCalledWith(expect.objectContaining({ q: "ada" }));

    const denied = await asHttp(() => api.get_0(httpReq() as never, clerk as never));
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({ error: "Forbidden: insufficient permissions" });
  });

  it("creates a guest with globalPersonId, rejects a bad body, and refuses a clerk", async () => {
    const api = new GuestsController();
    const denied = await asHttp(() => api.post_1(httpReq({ body: {} }) as never, clerk as never));
    expect(denied.status).toBe(403);
    expect(createGuest).not.toHaveBeenCalled();

    const invalid = await asHttp(() => api.post_1(httpReq({ body: {} }) as never, owner as never));
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual(expect.objectContaining({ error: expect.any(String) }));
    expect(createGuest).not.toHaveBeenCalled();

    const created = await asHttp(() =>
      api.post_1(
        httpReq({
          body: {
            fullName: "Test Guest",
            firstName: "Test",
            lastName: "Guest",
            globalPersonId: PERSON,
          },
        }) as never,
        owner as never,
      ),
    );
    expect(created.body).toEqual({ id: "guest-1", globalPersonId: PERSON });
    expect(createGuest).toHaveBeenCalledWith(expect.objectContaining({ globalPersonId: PERSON, firstName: "Test" }));
    const source = fs.readFileSync(path.join(controllerDir, "guests.ts"), "utf8");
    expect(source).toMatch(/@Post\("api\/guests"\)\s+@HttpCode\(201\)/);
  });
});
