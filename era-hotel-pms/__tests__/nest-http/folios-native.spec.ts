import fs from "node:fs";
import path from "node:path";
import { HttpException, UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { HotelStaffGuard } from "../../nest/native/guards/staff.guard";
import { PlacementFreezeGuard } from "../../nest/native/guards/placement-freeze.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";
import { HOTEL_SESSION_KEY } from "../../nest/native/session";

jest.mock("@/lib/services/folio.service", () => ({
  listFolios: jest.fn(async () => []),
  postCharge: jest.fn(async (input: { amount: number }) => ({ id: "chg-1", amount: input.amount })),
  postPayment: jest.fn(async (input: { amount: number; paymentMethod: string; bankTerminalId?: string; bankReference?: string }) => ({
    id: "pay-1",
    amount: input.amount,
    paymentMethod: input.paymentMethod,
    bankTerminalId: input.bankTerminalId ?? null,
    bankReference: input.bankReference ?? null,
  })),
  closeFolio: jest.fn(async (id: string) => ({ id, status: "CLOSED" })),
}));

jest.mock("@/lib/services/folio-settlement.service", () => ({
  getFolioSettlementPreview: jest.fn(async () => ({ balance: 0 })),
  settleFolio: jest.fn(async (input: { folioId: string; lines: { amount: number; method: string }[] }) => ({
    folioId: input.folioId,
    closed: true,
    lines: input.lines,
  })),
}));

import { closeFolio, postCharge, postPayment } from "@/lib/services/folio.service";
import { settleFolio } from "@/lib/services/folio-settlement.service";
import { FoliosController } from "../../nest/native/controllers/folios";
import { FoliosIdCloseController } from "../../nest/native/controllers/folios__id_close";
import { FoliosSettleController } from "../../nest/native/controllers/folios_settle";

const ORG = "11111111-1111-4111-8111-111111111111";
const FOLIO = "33333333-3333-4333-8333-333333333333";
const REVENUE = "22222222-2222-4222-8222-222222222222";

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
  const url = init?.url ?? "/api/folios";
  return {
    body: init?.body,
    params: init?.params ?? {},
    url,
    originalUrl: url,
    headers: { "x-request-id": "req-1" },
    get(name: string) {
      return name.toLowerCase() === "x-request-id" ? "req-1" : undefined;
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

function guardContext(init: { method?: string; url: string; sessionOrg?: string }) {
  const req = {
    method: init.method ?? "POST",
    url: init.url,
    originalUrl: init.url,
    headers: {},
    get() {
      return undefined;
    },
    [HOTEL_SESSION_KEY]: init.sessionOrg ? { organizationId: init.sessionOrg } : undefined,
  };
  return { switchToHttp: () => ({ getRequest: () => req }) };
}

describe("native folio, cash, and settlement controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("keeps staff money routes on the staff guard and settlement pending on the POS bridge", () => {
    expect(hotelAuthKind("/api/folios")).toBe("staff");
    expect(hotelAuthKind("/api/folios/settle")).toBe("staff");
    expect(hotelAuthKind("/api/front-cash/journal")).toBe("staff");
    expect(hotelAuthKind("/api/cash/shifts")).toBe("staff");
    expect(hotelAuthKind("/api/settlement/pending")).toBe("pos-bridge");
    const files = fs
      .readdirSync(controllerDir)
      .filter((name) => /^(folios|front-cash|settlement|cash_shifts)/.test(name) && name.endsWith(".ts"));
    expect(files).toHaveLength(30);
    for (const name of files) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("from 'next/");
      expect(source).not.toContain("getSatelliteSession");
      expect(source).not.toContain("sendBytes(");
      if (name === "settlement_pending.ts") {
        expect(source).not.toContain("@UseGuards(HotelStaffGuard)");
        expect(source).toContain("runWithStaffTenantIfPresent");
        expect(source).toContain("assertPosBridgeOrPermission");
      } else {
        expect(source).toContain("@UseGuards(HotelStaffGuard)");
        expect(source).toContain("withHotelTenant");
      }
    }
    const pay = fs.readFileSync(path.join(controllerDir, "folios_charges__chargeId_pay.ts"), "utf8");
    expect(pay).toContain("ensureOpenCashShift");
    expect(pay).toContain("auditRequest");
    const folios = fs.readFileSync(path.join(controllerDir, "folios.ts"), "utf8");
    expect(folios).toMatch(/@Post\("api\/folios"\)\s*@HttpCode\(201\)/);
    const settle = fs.readFileSync(path.join(controllerDir, "folios_settle.ts"), "utf8");
    expect(settle).toMatch(/@Post\("api\/folios\/settle"\)\s*@HttpCode\(201\)/);
    expect(settle).toContain("auditRequest");
  });

  it("returns 401 without a staff credential and 423 on a frozen folio write", async () => {
    const access = new ApiAccessGuard();
    expect(() => access.canActivate(guardContext({ url: "/api/folios", method: "POST" }) as never)).toThrow(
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
        freeze.canActivate(guardContext({ url: "/api/folios", method: "POST", sessionOrg: ORG }) as never);
        throw new Error("expected 423");
      } catch (err) {
        if (err instanceof Error && err.message === "expected 423") throw err;
        const http = err as HttpException;
        expect(http.getStatus()).toBe(423);
        expect(http.getResponse()).toEqual({ error: "Organization frozen for placement hop" });
      }
      expect(freeze.canActivate(guardContext({ url: "/api/folios", method: "GET", sessionOrg: ORG }) as never)).toBe(
        true,
      );
    } finally {
      if (previous === undefined) delete process.env.ERA_PLACEMENT_FROZEN_ORG_IDS;
      else process.env.ERA_PLACEMENT_FROZEN_ORG_IDS = previous;
    }
  });

  it("posts a charge with the amount unchanged and refuses a clerk", async () => {
    const api = new FoliosController();
    const charge = {
      reservationId: ORG,
      revenueCodeId: REVENUE,
      amount: 10.25,
      description: "minibar",
    };
    const ok = await asHttp(() => api.post_1(httpReq({ body: charge }) as never, owner as never));
    expect(ok.body).toEqual({ id: "chg-1", amount: 10.25 });
    expect(postCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 10.25,
        description: "minibar",
        audit: expect.objectContaining({ userId: "user-1" }),
      }),
    );

    const denied = await asHttp(() => api.post_1(httpReq({ body: charge }) as never, clerk as never));
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({ error: "Forbidden: insufficient permissions" });
  });

  it("posts a folio payment with fiscal fields unchanged", async () => {
    const api = new FoliosController();
    const ok = await asHttp(() =>
      api.post_1(
        httpReq({
          body: {
            folioId: FOLIO,
            amount: 20.5,
            paymentMethod: "CARD",
            bankReference: "RRN-1",
            bankTerminalId: "T-9",
          },
        }) as never,
        owner as never,
      ),
    );
    expect(ok.body).toEqual({
      id: "pay-1",
      amount: 20.5,
      paymentMethod: "CARD",
      bankTerminalId: "T-9",
      bankReference: "RRN-1",
    });
    expect(postPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        folioId: FOLIO,
        amount: 20.5,
        paymentMethod: "CARD",
        bankReference: "RRN-1",
        bankTerminalId: "T-9",
        createdByUserId: "user-1",
        auditRequest: expect.objectContaining({ headers: expect.any(Object) }),
      }),
    );
  });

  it("rejects an empty charge and closes a folio and a settlement with the same amounts", async () => {
    const folios = new FoliosController();
    const invalid = await asHttp(() => folios.post_1(httpReq({ body: {} }) as never, owner as never));
    expect(invalid.status).toBe(400);
    expect(postCharge).not.toHaveBeenCalled();
    expect(postPayment).not.toHaveBeenCalled();

    const close = new FoliosIdCloseController();
    const closed = await asHttp(() =>
      close.post_0(httpReq({ url: `/api/folios/${FOLIO}/close`, params: { id: FOLIO } }) as never, owner as never),
    );
    expect(closed.body).toEqual({ id: FOLIO, status: "CLOSED" });
    expect(closeFolio).toHaveBeenCalledWith(FOLIO);

    const settle = new FoliosSettleController();
    const settled = await asHttp(() =>
      settle.post_1(
        httpReq({
          url: "/api/folios/settle",
          body: {
            folioId: FOLIO,
            lines: [{ method: "CASH", amount: 7.75 }],
          },
        }) as never,
        owner as never,
      ),
    );
    expect(settled.body).toEqual({
      folioId: FOLIO,
      closed: true,
      lines: [{ method: "CASH", amount: 7.75 }],
    });
    expect(settleFolio).toHaveBeenCalledWith(
      expect.objectContaining({
        folioId: FOLIO,
        lines: [{ method: "CASH", amount: 7.75 }],
        createdByUserId: "user-1",
        auditRequest: expect.objectContaining({ headers: expect.any(Object) }),
      }),
    );
  });
});
