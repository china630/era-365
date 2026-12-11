import fs from "node:fs";
import path from "node:path";
import { HttpException, UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { HotelStaffGuard } from "../../nest/native/guards/staff.guard";
import { PlacementFreezeGuard } from "../../nest/native/guards/placement-freeze.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";
import { HOTEL_SESSION_KEY } from "../../nest/native/session";

jest.mock("@/lib/services/occupancy.service", () => ({
  getOccupancyGrid: jest.fn(async () => ({ rows: [{ roomId: "room-1" }] })),
}));

jest.mock("@/lib/services/reports.service", () => ({
  listRoomChangePlans: jest.fn(async () => [{ id: "plan-1" }]),
  createRoomChangePlan: jest.fn(async (input: { reservationId: string }) => ({ id: "plan-1", ...input })),
}));

jest.mock("@/lib/services/room-move-request.service", () => ({
  ...jest.requireActual("@/lib/services/room-move-request.service"),
  requestRoomMove: jest.fn(async () => ({ id: "move-1" })),
}));

import { getOccupancyGrid } from "@/lib/services/occupancy.service";
import { createRoomChangePlan, listRoomChangePlans } from "@/lib/services/reports.service";
import { ReportsOccupancyController } from "../../nest/native/controllers/reports_occupancy";
import { ReportsRoomChangesController } from "../../nest/native/controllers/reports_room-changes";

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

function httpReq(init?: { body?: unknown; url?: string; params?: Record<string, string> }) {
  const url = init?.url ?? "/api/reports/occupancy";
  return {
    body: init?.body,
    params: init?.params ?? {},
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

describe("native reports controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("keeps report routes on the staff guard and binary responses on sendBytes", () => {
    expect(hotelAuthKind("/api/reports/occupancy")).toBe("staff");
    expect(hotelAuthKind("/api/reports/pack/download")).toBe("staff");
    expect(hotelAuthKind("/api/reports/trial-balance/pdf")).toBe("staff");
    const files = fs.readdirSync(controllerDir).filter((name) => name.startsWith("reports") && name.endsWith(".ts"));
    expect(files).toHaveLength(22);
    const binary = new Set(["reports__slug_pdf.ts", "reports__slug_xlsx.ts", "reports_pack_download.ts"]);
    for (const name of files) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("from 'next/");
      expect(source).not.toContain("getSatelliteSession");
      expect(source).toContain("@UseGuards(HotelStaffGuard)");
      expect(source).toContain("withHotelTenant");
      if (binary.has(name)) {
        expect(source).toContain("@Res(");
        expect(source).toContain("sendBytes(");
      } else {
        expect(source).not.toContain("sendBytes(");
      }
    }
    const pdf = fs.readFileSync(path.join(controllerDir, "reports__slug_pdf.ts"), "utf8");
    expect(pdf).toContain("'Content-Type': 'application/pdf'");
    const xlsx = fs.readFileSync(path.join(controllerDir, "reports__slug_xlsx.ts"), "utf8");
    expect(xlsx).toContain("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const zip = fs.readFileSync(path.join(controllerDir, "reports_pack_download.ts"), "utf8");
    expect(zip).toContain("'Content-Type': 'application/zip'");
  });

  it("returns 401 without a staff credential and 423 on a frozen report write", async () => {
    const access = new ApiAccessGuard();
    expect(() => access.canActivate(guardContext({ url: "/api/reports/occupancy", method: "GET" }) as never)).toThrow(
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
        freeze.canActivate(
          guardContext({ url: "/api/reports/room-changes", method: "POST", sessionOrg: ORG }) as never,
        );
        throw new Error("expected 423");
      } catch (err) {
        if (err instanceof Error && err.message === "expected 423") throw err;
        const http = err as HttpException;
        expect(http.getStatus()).toBe(423);
        expect(http.getResponse()).toEqual({ error: "Organization frozen for placement hop" });
      }
      expect(
        freeze.canActivate(guardContext({ url: "/api/reports/occupancy", method: "GET", sessionOrg: ORG }) as never),
      ).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.ERA_PLACEMENT_FROZEN_ORG_IDS;
      else process.env.ERA_PLACEMENT_FROZEN_ORG_IDS = previous;
    }
  });

  it("returns the occupancy grid for an owner and refuses a clerk", async () => {
    const api = new ReportsOccupancyController();
    const ok = await asHttp(() => api.get_0(httpReq() as never, owner as never));
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ rows: [{ roomId: "room-1" }] });
    expect(getOccupancyGrid).toHaveBeenCalled();

    const denied = await asHttp(() => api.get_0(httpReq() as never, clerk as never));
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({ error: "Forbidden: insufficient permissions" });
    expect(listRoomChangePlans).not.toHaveBeenCalled();
  });

  it("lists room-change plans, rejects an empty write, and refuses a clerk", async () => {
    const api = new ReportsRoomChangesController();
    const listed = await asHttp(() =>
      api.get_0(httpReq({ url: "/api/reports/room-changes" }) as never, owner as never),
    );
    expect(listed.status).toBe(200);
    expect(listed.body).toEqual([{ id: "plan-1" }]);
    expect(listRoomChangePlans).toHaveBeenCalled();

    const denied = await asHttp(() =>
      api.post_1(httpReq({ url: "/api/reports/room-changes", body: {} }) as never, clerk as never),
    );
    expect(denied.status).toBe(403);
    expect(createRoomChangePlan).not.toHaveBeenCalled();

    const invalid = await asHttp(() =>
      api.post_1(httpReq({ url: "/api/reports/room-changes", body: {} }) as never, owner as never),
    );
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual(expect.objectContaining({ error: expect.any(String) }));
    expect(createRoomChangePlan).not.toHaveBeenCalled();
  });
});
