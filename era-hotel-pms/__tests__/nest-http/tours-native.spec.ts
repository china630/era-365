import fs from "node:fs";
import path from "node:path";
import { UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";

jest.mock("@/lib/hotel-module-gate", () => ({
  requireHotelModule: jest.fn(async () => undefined),
}));

jest.mock("@/lib/services/tour.service", () => {
  const actual = jest.requireActual("@/lib/services/tour.service");
  return {
    ...actual,
    payTourBooking: jest.fn(),
  };
});

jest.mock("@/lib/services/cash-shift.service", () => ({
  ensureOpenCashShift: jest.fn(),
}));

jest.mock("@/lib/services/pos.service", () => ({
  postRoomCharge: jest.fn(async () => ({
    charge: { id: "ch-1", amount: 12.5 },
    reservationId: "res-1",
    idempotent: false,
  })),
}));

import { payTourBooking } from "@/lib/services/tour.service";
import { postRoomCharge } from "@/lib/services/pos.service";
import { ToursBookingsIdPayController } from "../../nest/native/controllers/tours_bookings__id_pay";
import { PosRoomChargeController } from "../../nest/native/controllers/pos_room-charge";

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

const POS_BRIDGE = new Set([
  "pms_buffet-guest-nights.ts",
  "pms_guest-entitlements.ts",
  "pms_in-house.ts",
  "pms_pos-shift-status.ts",
  "pms_reservations__reservationId_folio-summary.ts",
  "pms_room-charges.ts",
  "pos_room-charge.ts",
]);

function httpReq(init?: {
  body?: unknown;
  url?: string;
  authorization?: string;
  bridge?: string;
  organizationId?: string;
}) {
  const url = init?.url ?? "/api/tours/bookings/booking-1/pay";
  const headers: Record<string, string> = {};
  if (init?.authorization) headers.authorization = init.authorization;
  if (init?.bridge) headers["x-pos-bridge-secret"] = init.bridge;
  if (init?.organizationId) headers["x-era-organization-id"] = init.organizationId;
  return {
    body: init?.body,
    params: { id: "booking-1" },
    url,
    originalUrl: url,
    headers,
    get(name: string) {
      return headers[name.toLowerCase()];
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

function guardContext(init: { url: string; bridge?: string }) {
  const headers: Record<string, string> = {};
  if (init.bridge) headers["x-pos-bridge-secret"] = init.bridge;
  const req = {
    method: "POST",
    url: init.url,
    originalUrl: init.url,
    headers,
    get(name: string) {
      return headers[name.toLowerCase()];
    },
  };
  return { switchToHttp: () => ({ getRequest: () => req }) };
}

describe("native tour, POS, PMS, and procedure controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.POS_BRIDGE_SECRET = "bridge-test";
  });

  it("keeps tour desks on the staff guard and POS bridge routes off it", () => {
    expect(hotelAuthKind("/api/tours/policy")).toBe("staff");
    expect(hotelAuthKind("/api/procedures")).toBe("staff");
    expect(hotelAuthKind("/api/spa/places")).toBe("staff");
    expect(hotelAuthKind("/api/medical/alerts")).toBe("staff");
    expect(hotelAuthKind("/api/pos/room-charge")).toBe("pos-bridge");
    expect(hotelAuthKind("/api/pms/in-house")).toBe("pos-bridge");
    const files = fs
      .readdirSync(controllerDir)
      .filter((name) => /^(tours|pos_|pms_|procedures|spa_|medical_)/.test(name) && name.endsWith(".ts"));
    expect(files).toHaveLength(27);
    for (const name of files) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("sendRouteError");
      if (POS_BRIDGE.has(name)) {
        expect(source).not.toContain("HotelStaffGuard");
        expect(source).toContain("withHotelPublicHttp");
        expect(source).toContain("assertPosBridgeOrPermission");
      } else {
        expect(source).toContain("HotelStaffGuard");
        expect(source).toContain("withHotelTenant");
      }
    }
    expect(fs.readFileSync(path.join(controllerDir, "pms_pos-shift-status.ts"), "utf8")).toContain("@HttpCode(204)");
  });

  it("rejects a missing POS credential and still admits the bridge header", () => {
    const guard = new ApiAccessGuard();
    expect(() =>
      guard.canActivate(guardContext({ url: "/api/pms/in-house" }) as never),
    ).toThrow(UnauthorizedException);
    expect(
      guard.canActivate(guardContext({ url: "/api/pos/room-charge", bridge: "present" }) as never),
    ).toBe(true);
  });

  it("refuses a clerk and an empty tour payment, and posts a new room charge as 201", async () => {
    const refused = await asHttp(() =>
      new ToursBookingsIdPayController().post_0(httpReq({ body: {} }) as never, clerk as never),
    );
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ error: "Forbidden: insufficient permissions" });

    const bad = await asHttp(() =>
      new ToursBookingsIdPayController().post_0(httpReq({ body: {} }) as never, owner as never),
    );
    expect(bad.status).toBe(400);
    expect(payTourBooking).not.toHaveBeenCalled();

    const posted = await asHttp(() =>
      new PosRoomChargeController().post_0(
        httpReq({
          url: "/api/pos/room-charge",
          bridge: "bridge-test",
          organizationId: ORG,
          body: {
            reservationId: "11111111-1111-4111-8111-111111111112",
            revenueCode: "FB",
            amount: 12.5,
            description: "lunch",
          },
        }) as never,
      ),
    );
    expect(posted.status).toBe(201);
    expect(posted.body).toEqual({
      id: "ch-1",
      amount: 12.5,
      reservationId: "res-1",
      idempotent: false,
    });
    expect(postRoomCharge).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 12.5, revenueCode: "FB", description: "lunch" }),
    );
  });
});
