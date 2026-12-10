import fs from "node:fs";
import path from "node:path";
import { UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";

jest.mock("@/lib/services/banquet.service", () => {
  const actual = jest.requireActual("@/lib/services/banquet.service");
  return { ...actual, createBanquetEvent: jest.fn() };
});

import { createBanquetEvent } from "@/lib/services/banquet.service";
import { BanquetsController } from "../../nest/native/controllers/banquets";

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

describe("native banquet, FO, group, and room controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");

  it("keeps these desks on the staff guard", () => {
    expect(hotelAuthKind("/api/banquets")).toBe("staff");
    expect(hotelAuthKind("/api/fo/sellable")).toBe("staff");
    expect(hotelAuthKind("/api/reservation-groups")).toBe("staff");
    expect(hotelAuthKind("/api/rooms")).toBe("staff");
    expect(hotelAuthKind("/api/room-plan")).toBe("staff");
    const files = fs
      .readdirSync(controllerDir)
      .filter(
        (name) =>
          /^(banquets|fo_|reservation-groups|executive_|rooms|room-plan|room-service_qr|stay_mobility)/.test(name) &&
          name.endsWith(".ts"),
      );
    expect(files).toHaveLength(29);
    for (const name of files) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("sendRouteError");
      expect(source).not.toContain("enterHotelStaff");
      expect(source).toContain("HotelStaffGuard");
      expect(source).toContain("withHotelTenant");
    }
    expect(fs.readFileSync(path.join(controllerDir, "banquets.ts"), "utf8")).toContain("@HttpCode(201)");
    expect(fs.readFileSync(path.join(controllerDir, "reservation-groups.ts"), "utf8")).toContain("@HttpCode(201)");
  });

  it("rejects a request with no staff credential", () => {
    expect(() => new ApiAccessGuard().canActivate(guardContext("/api/banquets") as never)).toThrow(
      UnauthorizedException,
    );
  });

  it("refuses a clerk and an empty banquet create", async () => {
    const refused = await asHttp(() =>
      new BanquetsController().post_1({ body: {}, params: {} } as never, clerk as never),
    );
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ error: "Forbidden: insufficient permissions" });

    const bad = await asHttp(() =>
      new BanquetsController().post_1({ body: {}, params: {} } as never, owner as never),
    );
    expect(bad.status).toBe(400);
    expect(createBanquetEvent).not.toHaveBeenCalled();
  });
});
