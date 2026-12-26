import fs from "node:fs";
import path from "node:path";
import { HttpException, UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { HotelStaffGuard } from "../../nest/native/guards/staff.guard";
import { PlacementFreezeGuard } from "../../nest/native/guards/placement-freeze.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";
import { HOTEL_SESSION_KEY } from "../../nest/native/session";
import { staffCookieHeader } from "./staff-cookie";

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "11111111-1111-4111-8111-111111111111",
  enterRequestTenant: () => undefined,
}));

jest.mock("@/lib/services/reservation.service", () => ({
  createReservation: jest.fn(async () => ({ id: "res-1" })),
  listReservations: jest.fn(async () => [{ id: "res-1" }]),
}));

jest.mock("@/lib/services/stay-operational-readiness.service", () => ({
  collectStayOperationalGaps: jest.fn(async () => ["gap"]),
}));

jest.mock("@/lib/services/checkout.service", () => ({
  checkoutReservation: jest.fn(async () => ({ id: "res-1", status: "CHECKED_OUT" })),
}));

jest.mock("@/lib/services/reservation-pricing.service", () => ({
  postRoomNight: jest.fn(async () => ({ posted: 1 })),
}));

jest.mock("@/lib/services/folio-deposit.service", () => ({
  getFolioReservationId: jest.fn(async () => null),
  moveHeldDepositsOntoFolio: jest.fn(async () => 0),
}));

jest.mock("@/lib/services/move-guest.service", () => ({
  moveGuestBetweenStays: jest.fn(),
}));

import { createReservation, listReservations } from "@/lib/services/reservation.service";
import { checkoutReservation } from "@/lib/services/checkout.service";
import { postRoomNight } from "@/lib/services/reservation-pricing.service";
import { ReservationsController } from "../../nest/native/controllers/reservations";
import { staffCookieHeader } from "./staff-cookie";
import { ReservationsIdCheckOutController } from "../../nest/native/controllers/reservations__id_check-out";
import { ReservationsIdPricingPostNightController } from "../../nest/native/controllers/reservations__id_pricing_post-night";
import { ReservationsIdDepositsApplyController } from "../../nest/native/controllers/reservations__id_deposits_apply";
import { ReservationsIdPaxPaxIdMoveController } from "../../nest/native/controllers/reservations__id_pax__paxId_move";

const ORG = "11111111-1111-4111-8111-111111111111";
const ROOM = "22222222-2222-4222-8222-222222222222";
const GUEST = "33333333-3333-4333-8333-333333333333";
const RATE = "44444444-4444-4444-8444-444444444444";

const owner = {
  sub: "user-1",
  organizationId: ORG,
  login: "desk",
  email: "desk@example.test",
  role: "FRONT_DESK",
  permissions: [] as string[],
  isOwner: true,
};

const clerk = { ...owner, isOwner: false, role: "FRONT_DESK", permissions: [] as string[] };

function httpReq(init?: {
  body?: unknown;
  params?: Record<string, string>;
  url?: string;
  headers?: Record<string, string>;
}) {
  const headers = init?.headers ?? {};
  const url = init?.url ?? "/api/reservations";
  return {
    body: init?.body,
    params: init?.params ?? {},
    url,
    originalUrl: url,
    headers,
    get(name: string) {
      const found = Object.entries(headers).find(([key]) => key.toLowerCase() === name.toLowerCase());
      return found?.[1];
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

describe("native reservation controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("keeps reservation routes on the staff auth kind and the staff guard", () => {
    expect(hotelAuthKind("/api/reservations")).toBe("staff");
    expect(hotelAuthKind("/api/reservations/res-1/check-in")).toBe("staff");
    expect(hotelAuthKind("/api/reservations/res-1/pricing/recalc")).toBe("staff");
    const files = fs.readdirSync(controllerDir).filter((name) => name.startsWith("reservations") && name.endsWith(".ts"));
    expect(files.length).toBe(46);
    for (const name of files) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).toContain("@UseGuards(HotelStaffGuard)");
      expect(source).toContain("withHotelTenant");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain("@Res(");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("from 'next/");
      expect(source).not.toContain('JSON.stringify(httpReq.body ?? "")');
    }
  });

  it("returns 401 without a staff credential and 423 on a frozen write", async () => {
    const access = new ApiAccessGuard();
    expect(() => access.canActivate(guardContext({ url: "/api/reservations" }) as never)).toThrow(UnauthorizedException);
    expect(() =>
      access.canActivate(guardContext({ url: "/api/reservations/res-1/check-out", method: "POST" }) as never),
    ).toThrow(UnauthorizedException);
    expect(
      access.canActivate(
        guardContext({ url: "/api/reservations", method: "GET", headers: { cookie: staffCookieHeader() } }) as never,
      ),
    ).toBe(true);

    const staff = new HotelStaffGuard();
    await expect(
      staff.canActivate({
        switchToHttp: () => ({ getRequest: () => ({ headers: {}, get: () => undefined }) }),
      } as never),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const previous = process.env.ERA_PLACEMENT_FROZEN_ORG_IDS;
    process.env.ERA_PLACEMENT_FROZEN_ORG_IDS = ORG;
    try {
      const freeze = new PlacementFreezeGuard();
      try {
        freeze.canActivate(guardContext({ url: "/api/reservations", method: "POST", sessionOrg: ORG }) as never);
        throw new Error("expected 423");
      } catch (err) {
        if (err instanceof Error && err.message === "expected 423") throw err;
        const http = err as HttpException;
        expect(http.getStatus()).toBe(423);
        expect(http.getResponse()).toEqual({ error: "Organization frozen for placement hop" });
      }
      expect(
        freeze.canActivate(guardContext({ url: "/api/reservations", method: "GET", sessionOrg: ORG }) as never),
      ).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.ERA_PLACEMENT_FROZEN_ORG_IDS;
      else process.env.ERA_PLACEMENT_FROZEN_ORG_IDS = previous;
    }
  });

  it("lists reservations for a reader and refuses a clerk without the permission", async () => {
    const list = new ReservationsController();
    const ok = await asHttp(() =>
      list.get_0(httpReq({ url: "/api/reservations?status=CONFIRMED" }) as never, owner as never),
    );
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual([{ id: "res-1" }]);
    expect(listReservations).toHaveBeenCalledWith("CONFIRMED", undefined, {
      includeParty: false,
      transferPicker: false,
      q: undefined,
    });

    const picker = await asHttp(() =>
      list.get_0(
        httpReq({
          url: "/api/reservations?status=CONFIRMED,OPTION,IN_HOUSE&transferPicker=1&includeParty=1&guestId=22222222-2222-4222-8222-222222222222&q=903",
        }) as never,
        owner as never,
      ),
    );
    expect(picker.status).toBe(200);
    expect(listReservations).toHaveBeenLastCalledWith(
      ["CONFIRMED", "OPTION", "IN_HOUSE"],
      "22222222-2222-4222-8222-222222222222",
      { includeParty: true, transferPicker: true, q: "903" },
    );

    const denied = await asHttp(() => list.get_0(httpReq() as never, clerk as never));
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({ error: "Forbidden: insufficient permissions" });
  });

  it("creates a reservation, rejects a bad body, and keeps the audit header", async () => {
    const list = new ReservationsController();
    const denied = await asHttp(() => list.post_1(httpReq({ body: {} }) as never, clerk as never));
    expect(denied.status).toBe(403);
    expect(createReservation).not.toHaveBeenCalled();

    const invalid = await asHttp(() => list.post_1(httpReq({ body: {} }) as never, owner as never));
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual(expect.objectContaining({ error: expect.any(String) }));
    expect(createReservation).not.toHaveBeenCalled();

    const created = await asHttp(() =>
      list.post_1(
        httpReq({
          body: {
            roomTypeId: ROOM,
            guestId: GUEST,
            ratePlanId: RATE,
            checkInDate: "2026-12-10",
            checkOutDate: "2026-12-12",
          },
          headers: { "x-request-id": "req-res" },
        }) as never,
        owner as never,
      ),
    );
    expect(created.status).toBe(200);
    expect(created.body).toEqual({ id: "res-1", operationalGaps: ["gap"] });
    const createSource = fs.readFileSync(path.join(controllerDir, "reservations.ts"), "utf8");
    expect(createSource).toMatch(/@Post\("api\/reservations"\)\s+@HttpCode\(201\)/);
    const input = (createReservation as jest.Mock).mock.calls[0][0] as {
      guestId: string;
      audit: { userId?: string; request: { headers: { get(name: string): string | null } } };
    };
    expect(input.guestId).toBe(GUEST);
    expect(input.audit.userId).toBe("user-1");
    expect(input.audit.request.headers.get("x-request-id")).toBe("req-res");
  });

  it("treats an empty checkout body as options and validates pricing and deposit writes", async () => {
    const checkout = new ReservationsIdCheckOutController();
    for (const body of [undefined, "", {}]) {
      const result = await asHttp(() =>
        checkout.post_0(httpReq({ body, params: { id: "res-1" } }) as never, owner as never),
      );
      expect(result.status).toBe(200);
    }
    const calls = (checkoutReservation as jest.Mock).mock.calls;
    expect(calls).toHaveLength(3);
    for (const args of calls) {
      expect(args[0]).toBe("res-1");
      expect(args[1].createdByUserId).toBe("user-1");
      expect(args[1].transferToCityLedger).toBeUndefined();
    }

    const night = new ReservationsIdPricingPostNightController();
    const badNight = await asHttp(() =>
      night.post_0(httpReq({ body: {}, params: { id: "res-1" } }) as never, owner as never),
    );
    expect(badNight.status).toBe(400);
    expect(postRoomNight).not.toHaveBeenCalled();
    const posted = await asHttp(() =>
      night.post_0(
        httpReq({ body: { date: "2026-12-10" }, params: { id: "res-1" } }) as never,
        owner as never,
      ),
    );
    expect(posted.body).toEqual({ posted: 1 });
    expect(postRoomNight).toHaveBeenCalledWith("res-1", "2026-12-10");

    const apply = new ReservationsIdDepositsApplyController();
    const missing = await asHttp(() =>
      apply.post_0(
        httpReq({
          body: { folioId: "55555555-5555-4555-8555-555555555555", amount: 10 },
          params: { id: "res-1" },
        }) as never,
        owner as never,
      ),
    );
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: "Folio not found" });

    const move = new ReservationsIdPaxPaxIdMoveController();
    const noTarget = await asHttp(() =>
      move.post_0(httpReq({ body: "", params: { id: "res-1", paxId: "pax-1" } }) as never, owner as never),
    );
    expect(noTarget.status).toBe(400);
    expect(noTarget.body).toEqual({ error: "toReservationId is required" });
  });
});
