jest.mock("@/lib/prisma", () => ({
  prisma: {
    ticket: { findFirst: jest.fn() },
    posShift: { findFirst: jest.fn() },
    tableReservation: { findFirst: jest.fn() },
  },
}));

const assertPinMock = jest.fn();
jest.mock("@/lib/outlet-session-scope", () => ({
  assertPinSessionOutletAccess: (...args: unknown[]) => assertPinMock(...args),
  sessionResolvedOutletId: (session: { outletId?: string }, cookie?: string) =>
    session.outletId?.trim() || cookie?.trim() || null,
}));

import { guardPinOutletDataForRequest } from "@/lib/pin-outlet-data-guard";

function mockRes() {
  const res = {
    statusCode: 200,
    body: null as unknown,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(body: unknown) {
      res.body = body;
      return res;
    },
  };
  return res;
}

describe("guardPinOutletDataForRequest", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    assertPinMock.mockResolvedValue(null);
  });

  it("denies PIN report when query outletId is not assigned", async () => {
    assertPinMock.mockResolvedValueOnce({ error: "Forbidden", status: 403 });
    const session = { pin: true, sub: "staff-1", organizationId: "org-1", outletId: "outlet-ta1" };
    const req = {
      originalUrl: "/api/reports/x?outletId=outlet-ta2",
      query: { outletId: "outlet-ta2" },
    };
    const res = mockRes();
    const blocked = await guardPinOutletDataForRequest(req, session, res);
    expect(blocked).toBe(true);
    expect(res.statusCode).toBe(403);
    expect(assertPinMock).toHaveBeenCalledWith(session, "outlet-ta2");
  });

  it("allows PIN when query outletId matches assignment", async () => {
    const session = { pin: true, sub: "staff-1", organizationId: "org-1", outletId: "outlet-ta1" };
    const req = {
      originalUrl: "/api/reports/journal?outletId=outlet-ta1",
      query: { outletId: "outlet-ta1" },
    };
    const res = mockRes();
    const blocked = await guardPinOutletDataForRequest(req, session, res);
    expect(blocked).toBe(false);
  });

  it("blocks org-wide catalog prefix when PIN has no session outlet", async () => {
    const session = { pin: true, sub: "staff-1", organizationId: "org-1" };
    const req = { originalUrl: "/api/catalog/snapshot" };
    const res = mockRes();
    const blocked = await guardPinOutletDataForRequest(req, session, res);
    expect(blocked).toBe(true);
    expect(res.body).toEqual({ error: "OUTLET_REQUIRED" });
  });
});