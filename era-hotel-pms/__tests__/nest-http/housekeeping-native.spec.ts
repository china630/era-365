import fs from "node:fs";
import path from "node:path";
import { HttpException, UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { HotelStaffGuard } from "../../nest/native/guards/staff.guard";
import { PlacementFreezeGuard } from "../../nest/native/guards/placement-freeze.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";
import { HOTEL_SESSION_KEY } from "../../nest/native/session";

jest.mock("@/lib/services/housekeeping.service", () => ({
  listTasks: jest.fn(async () => [{ id: "task-1" }]),
  completeTask: jest.fn(),
}));

jest.mock("@/lib/services/room.service", () => ({
  setRoomOOO: jest.fn(),
  setRoomOOS: jest.fn(),
  returnRoomToService: jest.fn(),
}));

jest.mock("@/lib/services/hk-consumption.service", () => ({
  listHkConsumption: jest.fn(async () => []),
  saveHkConsumption: jest.fn(async (body: { sku: string; qty: number }) => ({ id: "line-1", ...body })),
}));

jest.mock("@/lib/duty-schedules/duty-schedule.service", () => ({
  DutyScheduleError: class DutyScheduleError extends Error {
    status = 409;
    code = "DUTY";
  },
  parseDeptParam: (raw: string) => raw,
  getOrCreateWeek: jest.fn(async () => ({ id: "week-1" })),
  copyPreviousWeek: jest.fn(),
  deleteCell: jest.fn(),
  setWeekStatus: jest.fn(),
  upsertCell: jest.fn(),
  listAxes: jest.fn(),
  upsertAxis: jest.fn(),
  deleteAxis: jest.fn(),
}));

import { listTasks } from "@/lib/services/housekeeping.service";
import { saveHkConsumption } from "@/lib/services/hk-consumption.service";
import { getOrCreateWeek } from "@/lib/duty-schedules/duty-schedule.service";
import { HousekeepingTasksController } from "../../nest/native/controllers/housekeeping_tasks";
import { HousekeepingConsumptionController } from "../../nest/native/controllers/housekeeping_consumption";
import { DutySchedulesDeptWeekController } from "../../nest/native/controllers/duty-schedules__dept_week";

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
  const url = init?.url ?? "/api/housekeeping/tasks";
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

describe("native housekeeping controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("keeps housekeeping and duty routes on the staff guard", () => {
    expect(hotelAuthKind("/api/housekeeping/tasks")).toBe("staff");
    expect(hotelAuthKind("/api/housekeeping/sheet")).toBe("staff");
    expect(hotelAuthKind("/api/duty-schedules/reception/week")).toBe("staff");
    const files = fs
      .readdirSync(controllerDir)
      .filter((name) => (name.startsWith("housekeeping") || name.startsWith("duty-schedules")) && name.endsWith(".ts"));
    expect(files.filter((name) => name.startsWith("housekeeping"))).toHaveLength(25);
    expect(files.filter((name) => name.startsWith("duty-schedules"))).toHaveLength(5);
    for (const name of files) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("from 'next/");
      expect(source).not.toContain("getSatelliteSession");
      expect(source).toContain("@UseGuards(HotelStaffGuard)");
      expect(source).toContain("withHotelTenant");
      if (name === "housekeeping_sheet.ts") {
        expect(source).toContain("@Res(");
        expect(source).toContain("sendBytes(");
      } else {
        expect(source).not.toContain("@Res(");
      }
    }
    const consumption = fs.readFileSync(path.join(controllerDir, "housekeeping_consumption.ts"), "utf8");
    expect(consumption).toMatch(/@Post\("api\/housekeeping\/consumption"\)\s+@HttpCode\(201\)/);
    const reverse = fs.readFileSync(path.join(controllerDir, "housekeeping_consumption__id_reverse.ts"), "utf8");
    expect(reverse).toMatch(/@HttpCode\(201\)/);
  });

  it("returns 401 without a staff credential and 423 on a frozen housekeeping write", async () => {
    const access = new ApiAccessGuard();
    expect(() => access.canActivate(guardContext({ url: "/api/housekeeping/tasks" }) as never)).toThrow(
      UnauthorizedException,
    );
    expect(() =>
      access.canActivate(guardContext({ url: "/api/duty-schedules/reception/week", method: "GET" }) as never),
    ).toThrow(UnauthorizedException);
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
          guardContext({ url: "/api/housekeeping/tasks", method: "POST", sessionOrg: ORG }) as never,
        );
        throw new Error("expected 423");
      } catch (err) {
        if (err instanceof Error && err.message === "expected 423") throw err;
        const http = err as HttpException;
        expect(http.getStatus()).toBe(423);
        expect(http.getResponse()).toEqual({ error: "Organization frozen for placement hop" });
      }
      expect(
        freeze.canActivate(
          guardContext({ url: "/api/housekeeping/tasks", method: "GET", sessionOrg: ORG }) as never,
        ),
      ).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.ERA_PLACEMENT_FROZEN_ORG_IDS;
      else process.env.ERA_PLACEMENT_FROZEN_ORG_IDS = previous;
    }
  });

  it("lists tasks for an owner and refuses a clerk", async () => {
    const api = new HousekeepingTasksController();
    const ok = await asHttp(() => api.get_0(httpReq() as never, owner as never));
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual([{ id: "task-1" }]);
    expect(listTasks).toHaveBeenCalled();

    const denied = await asHttp(() => api.get_0(httpReq() as never, clerk as never));
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({ error: "Forbidden: insufficient permissions" });
  });

  it("rejects an empty consumption body and saves a line for an owner", async () => {
    const api = new HousekeepingConsumptionController();
    const denied = await asHttp(() =>
      api.post_1(httpReq({ url: "/api/housekeeping/consumption", body: { sku: "SOAP", qty: 1 } }) as never, clerk as never),
    );
    expect(denied.status).toBe(403);
    expect(saveHkConsumption).not.toHaveBeenCalled();

    const invalid = await asHttp(() => api.post_1(httpReq({ body: {} }) as never, owner as never));
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual(expect.objectContaining({ error: expect.any(String) }));
    expect(saveHkConsumption).not.toHaveBeenCalled();

    const created = await asHttp(() =>
      api.post_1(httpReq({ body: { sku: "SOAP", qty: 2 } }) as never, owner as never),
    );
    expect(created.status).toBe(200);
    expect(created.body).toEqual({ id: "line-1", sku: "SOAP", qty: 2 });
    expect(saveHkConsumption).toHaveBeenCalledWith({ sku: "SOAP", qty: 2 });
  });

  it("requires weekStart on the duty week read and returns the week for an owner", async () => {
    const api = new DutySchedulesDeptWeekController();
    const missing = await asHttp(() =>
      api.get_0(
        httpReq({ url: "/api/duty-schedules/reception/week", params: { dept: "reception" } }) as never,
        owner as never,
      ),
    );
    expect(missing.status).toBe(400);
    expect(missing.body).toEqual({ error: "weekStart required", code: "WEEK_START_REQUIRED" });
    expect(getOrCreateWeek).not.toHaveBeenCalled();

    const denied = await asHttp(() =>
      api.get_0(
        httpReq({
          url: "/api/duty-schedules/reception/week?weekStart=2026-12-07",
          params: { dept: "reception" },
        }) as never,
        clerk as never,
      ),
    );
    expect(denied.status).toBe(403);

    const ok = await asHttp(() =>
      api.get_0(
        httpReq({
          url: "/api/duty-schedules/reception/week?weekStart=2026-12-07",
          params: { dept: "reception" },
        }) as never,
        owner as never,
      ),
    );
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ id: "week-1" });
    expect(getOrCreateWeek).toHaveBeenCalledWith("reception", "2026-12-07");
  });
});
