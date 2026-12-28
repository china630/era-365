import fs from "node:fs";
import path from "node:path";
import { HttpException, UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { HotelStaffGuard } from "../../nest/native/guards/staff.guard";
import { PlacementFreezeGuard } from "../../nest/native/guards/placement-freeze.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";
import { HOTEL_SESSION_KEY } from "../../nest/native/session";

jest.mock("@/lib/services/agency-ledger.service", () => ({
  listAgencies: jest.fn(async () => [{ id: "ag-1", code: "A", name: "Alpha", active: true }]),
  getAgencyLedger: jest.fn(),
}));

jest.mock("@/lib/services/agency-commission.service", () => {
  const actual = jest.requireActual("@/lib/services/agency-commission.service");
  return {
    ...actual,
    disputeCommissionLine: jest.fn(async () => ({ id: "line-1" })),
  };
});

import { listAgencies } from "@/lib/services/agency-ledger.service";
import { disputeCommissionLine } from "@/lib/services/agency-commission.service";
import { AgenciesController } from "../../nest/native/controllers/agencies";
import { AgencyLedgerController } from "../../nest/native/controllers/agency_ledger";
import { DistributionAgencyCommissionBatchesIdPayController } from "../../nest/native/controllers/distribution_agency-commission_batches__id_pay";
import { DistributionAgencyCommissionLinesIdDisputeController } from "../../nest/native/controllers/distribution_agency-commission_lines__id_dispute";
import { staffCookieHeader } from "./staff-cookie";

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

function httpReq(init?: { body?: unknown; url?: string; params?: Record<string, string>; cookie?: string }) {
  const url = init?.url ?? "/api/agencies";
  const headers: Record<string, string> = {};
  if (init?.cookie) headers.cookie = init.cookie;
  return {
    body: init?.body,
    params: init?.params ?? {},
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

function guardContext(init: { method?: string; url: string; cookie?: string; sessionOrg?: string }) {
  const headers: Record<string, string> = {};
  if (init.cookie) headers.cookie = init.cookie;
  const req = {
    method: init.method ?? "GET",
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

describe("native distribution, agency, and company controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("keeps staff desks on the staff guard and the agency portal off it", () => {
    expect(hotelAuthKind("/api/agencies")).toBe("staff");
    expect(hotelAuthKind("/api/companies")).toBe("staff");
    expect(hotelAuthKind("/api/channel/health")).toBe("staff");
    expect(hotelAuthKind("/api/distribution/agency-commission/summary")).toBe("staff");
    expect(hotelAuthKind("/api/agency/ledger")).toBe("agency");
    expect(hotelAuthKind("/api/agency/reservations")).toBe("agency");
    const files = fs
      .readdirSync(controllerDir)
      .filter((name) => /^(distribution|agencies|agency_|companies|channel)/.test(name) && name.endsWith(".ts"));
    expect(files).toHaveLength(29);
    for (const name of files) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("from 'next/");
      expect(source).not.toContain("getSatelliteSession");
      expect(source).not.toContain("sendBytes(");
      if (name.startsWith("agency_")) {
        expect(source).not.toContain("@UseGuards(HotelStaffGuard)");
        expect(source).toContain("runWithStaffTenantIfPresent");
        expect(source).toContain("requireAgencyPortalSession");
      } else {
        expect(source).toContain("@UseGuards(HotelStaffGuard)");
        expect(source).toContain("withHotelTenant");
      }
    }
    const pay = fs.readFileSync(
      path.join(controllerDir, "distribution_agency-commission_batches__id_pay.ts"),
      "utf8",
    );
    expect(pay).toContain("refuseHotelCommissionPay");
  });

  it("rejects a staff cookie on the agency portal and a missing agency credential", async () => {
    const access = new ApiAccessGuard();
    expect(() =>
      access.canActivate(
        guardContext({ url: "/api/agency/ledger", cookie: staffCookieHeader("staff-token") }) as never,
      ),
    ).toThrow(UnauthorizedException);
    expect(() => access.canActivate(guardContext({ url: "/api/agency/ledger" }) as never)).toThrow(UnauthorizedException);
    expect(
      access.canActivate(
        guardContext({ url: "/api/agency/ledger", cookie: "era_agency_session=agency-token" }) as never,
      ),
    ).toBe(true);

    const ledger = await asHttp(() => new AgencyLedgerController().get_0(httpReq({ url: "/api/agency/ledger" }) as never));
    expect(ledger.status).toBe(401);
    expect(ledger.body).toEqual({ error: "Unauthorized" });
  });

  it("lists agencies for an owner, refuses a clerk, and freezes a commission write", async () => {
    const api = new AgenciesController();
    const ok = await asHttp(() => api.get_0(httpReq() as never, owner as never));
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual([{ id: "ag-1", code: "A", name: "Alpha", active: true }]);
    expect(listAgencies).toHaveBeenCalled();

    const denied = await asHttp(() => api.get_0(httpReq() as never, clerk as never));
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({ error: "Forbidden: insufficient permissions" });

    const previous = process.env.ERA_PLACEMENT_FROZEN_ORG_IDS;
    process.env.ERA_PLACEMENT_FROZEN_ORG_IDS = ORG;
    try {
      const freeze = new PlacementFreezeGuard();
      try {
        freeze.canActivate(
          guardContext({
            url: "/api/distribution/agency-commission/lines/line-1/dispute",
            method: "POST",
            sessionOrg: ORG,
          }) as never,
        );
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

  it("keeps hotel commission pay in Finance and rejects an empty dispute", async () => {
    const pay = await asHttp(() =>
      new DistributionAgencyCommissionBatchesIdPayController().post_0(
        httpReq({
          url: "/api/distribution/agency-commission/batches/batch-1/pay",
          params: { id: "batch-1" },
          body: {},
        }) as never,
        owner as never,
      ),
    );
    expect(pay.status).toBe(409);
    expect(pay.body).toEqual(
      expect.objectContaining({
        error: "Agency commission is paid in Finance only (AP handoff).",
        code: "FINANCE_ONLY_COMMISSION_PAY",
      }),
    );

    const dispute = await asHttp(() =>
      new DistributionAgencyCommissionLinesIdDisputeController().post_0(
        httpReq({
          url: "/api/distribution/agency-commission/lines/line-1/dispute",
          params: { id: "line-1" },
          body: {},
        }) as never,
        owner as never,
      ),
    );
    expect(dispute.status).toBe(400);
    expect(disputeCommissionLine).not.toHaveBeenCalled();
  });
});
