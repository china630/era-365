import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";

jest.mock("@/lib/services/stock.service", () => ({
  createProduct: jest.fn(),
  listProducts: jest.fn(),
}));

jest.mock("@/lib/services/service-work-order.service", () => ({
  createServiceRequest: jest.fn(async () => ({ id: "sr-1" })),
  findRoomIdByNumber: jest.fn(async () => undefined),
  createRecurringServiceSchedule: jest.fn(),
  listRecurringServiceSchedules: jest.fn(),
  runDueRecurringSchedules: jest.fn(),
}));

import { createProduct } from "@/lib/services/stock.service";
import { createServiceRequest } from "@/lib/services/service-work-order.service";
import { StockProductsController } from "../../nest/native/controllers/stock_products";
import { ServiceGuestRequestController } from "../../nest/native/controllers/service_guest-request";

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

const FILES = [
  "bookings_quote.ts",
  "business-date.ts",
  "clinic_capacity.ts",
  "concierge.ts",
  "counterparties_voen-preview.ts",
  "dispatch.ts",
  "fiscal_devices.ts",
  "fleet_vehicles.ts",
  "fleet_vehicles__id.ts",
  "fx-preview.ts",
  "guest_app_routes.ts",
  "import.ts",
  "import__entity.ts",
  "infotour_promo.ts",
  "mdm_person-lookup.ts",
  "mdm_person-merge.ts",
  "mdm_person-ops-profile.ts",
  "migration__id_submit.ts",
  "migration_registrations.ts",
  "migration_registrations__id_prefill.ts",
  "platform_billing-snapshot.ts",
  "service_guest-request.ts",
  "service_recurring.ts",
  "service_requests.ts",
  "service_requests__id.ts",
  "service-tasks.ts",
  "stock_movements.ts",
  "stock_products.ts",
  "stock_products__id.ts",
  "stock_warehouses.ts",
  "tourism__id_retry.ts",
  "tourism_failed.ts",
  "transfers.ts",
  "transfers__id.ts",
];

const STAFF_CLASS = FILES.filter(
  (name) =>
    ![
      "guest_app_routes.ts",
      "import.ts",
      "import__entity.ts",
      "service_guest-request.ts",
      "service_recurring.ts",
    ].includes(name),
);

function guardContext(url: string) {
  const req = {
    method: "POST",
    url,
    originalUrl: url,
    headers: {},
    get() {
      return undefined;
    },
  };
  return { switchToHttp: () => ({ getRequest: () => req }) };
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

describe("native remaining hotel controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");
  const previousGuestToken = process.env.SERVICE_GUEST_TOKEN;

  afterEach(() => {
    if (previousGuestToken === undefined) delete process.env.SERVICE_GUEST_TOKEN;
    else process.env.SERVICE_GUEST_TOKEN = previousGuestToken;
  });

  it("keeps staff desks on the staff guard and leaves public, cron, guest, and import checks in place", () => {
    expect(hotelAuthKind("/api/stock/products")).toBe("staff");
    expect(hotelAuthKind("/api/import")).toBe("staff");
    expect(hotelAuthKind("/api/service/guest-request")).toBe("public");
    expect(hotelAuthKind("/api/service/recurring")).toBe("cron-secret");
    expect(hotelAuthKind("/api/guest-app/trip")).toBe("guest-app");
    expect(FILES).toHaveLength(34);
    for (const name of FILES) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("from 'next/");
      expect(source).not.toContain("sendRouteError");
      expect(source).not.toContain("enterHotelStaff");
    }
    for (const name of STAFF_CLASS) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).toContain("@UseGuards(HotelStaffGuard)");
      expect(source).toContain("withHotelTenant");
    }
    const guest = fs.readFileSync(path.join(controllerDir, "guest_app_routes.ts"), "utf8");
    expect(guest).not.toMatch(/@Controller\(\)\s*@UseGuards/);
    expect(guest.slice(guest.indexOf('api/guest-app/exchange') - 60, guest.indexOf('api/guest-app/exchange'))).not.toContain(
      "HotelStaffGuard",
    );
    expect(guest).toContain("withHotelTenant");
    const recurring = fs.readFileSync(path.join(controllerDir, "service_recurring.ts"), "utf8");
    expect(recurring.slice(recurring.indexOf('api/service/recurring")') , recurring.indexOf("async put_2"))).toContain(
      "HotelStaffGuard",
    );
    expect(recurring.slice(recurring.lastIndexOf("@Put"), recurring.indexOf("async put_2"))).not.toContain("UseGuards");
    expect(recurring).toContain('cronSecretEnv: "SERVICE_CRON_SECRET"');
    const guestRequest = fs.readFileSync(path.join(controllerDir, "service_guest-request.ts"), "utf8");
    expect(guestRequest).not.toContain("HotelStaffGuard");
    expect(guestRequest).toContain("process.env.SERVICE_GUEST_TOKEN");
    expect(guestRequest).toContain("@HttpCode(201)");
    for (const name of ["import.ts", "import__entity.ts"]) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).not.toContain("HotelStaffGuard");
      expect(source).toContain("hotelNestSession");
      expect(source).toContain("assertHotelImportAccess");
    }
    expect(fs.readFileSync(path.join(controllerDir, "import__entity.ts"), "utf8")).toContain("readNestForm");
  });

  it("rejects a request with no staff credential on a staff desk", () => {
    expect(() => new ApiAccessGuard().canActivate(guardContext("/api/stock/products") as never)).toThrow(
      UnauthorizedException,
    );
  });

  it("refuses a clerk and an empty stock product", async () => {
    const refused = await asHttp(() =>
      new StockProductsController().post_1({ body: {}, params: {} } as never, clerk as never),
    );
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ error: "Forbidden: insufficient permissions" });

    const bad = await asHttp(() =>
      new StockProductsController().post_1({ body: {}, params: {} } as never, owner as never),
    );
    expect(bad.status).toBe(400);
    expect(createProduct).not.toHaveBeenCalled();
  });

  it("rejects a guest service request when the optional token does not match", async () => {
    process.env.SERVICE_GUEST_TOKEN = crypto.randomBytes(16).toString("hex");
    const denied = await asHttp(() =>
      new ServiceGuestRequestController().post_0({
        body: { title: "Towel", token: "wrong" },
        params: {},
      } as never),
    );
    expect(denied.status).toBe(401);
    expect(denied.body).toEqual({ error: "Invalid token" });
    expect(createServiceRequest).not.toHaveBeenCalled();

    const bad = await asHttp(() =>
      new ServiceGuestRequestController().post_0({ body: {}, params: {} } as never),
    );
    expect(bad.status).toBe(400);
  });
});
