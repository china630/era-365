import { invokeRegistered } from "./nest-route";
jest.mock("next/headers", () => ({
  cookies: jest.fn(async () => ({ get: () => undefined })),
  headers: jest.fn(async () => ({
    get: (name: string) => (name === "x-era-pathname" ? "/api/auth/me" : null),
  })),
}));

jest.mock("@era/satellite-kit", () => {
  class IndustryModuleInactiveError extends Error {
    status = 403;
    moduleKey: string;
    constructor(moduleKey: string) {
      super(`Industry module not active: ${moduleKey}`);
      this.name = "IndustryModuleInactiveError";
      this.moduleKey = moduleKey;
    }
  }
  return {
    IndustryModuleInactiveError,
    describeStaffCredentialRouteError: () => null,
    requireSatelliteModule: jest.fn(),
    runWithSatelliteTenant: async (_ctx: unknown, fn: () => unknown) => fn(),
    readSatelliteStaffSession: jest.fn(async () => ({
      session: { sub: "u-1", login: "staff", role: "STAFF", organizationId: "org-1" },
      user: { organizationId: "org-1", active: true },
    })),
  };
});

jest.mock("@/lib/prisma", () => ({
  prisma: {
    trip: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

describe("Logistics POD / fuel negative paths (AC-LOG-POD)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("POD capture", () => {
    it("rejects POD without recipient", async () => {
      const { register: __reg_POST_trips__id_pod } = await import("../nest/generated/trips__id_pod");
      const POST = (req?: Request, _params?: unknown) => invokeRegistered(__reg_POST_trips__id_pod, req ?? new Request("http://localhost/api/trips/x/pod"));
      const res = await POST(
        new Request("http://localhost/api/trips/t1/pod", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ notes: "left at door" }),
        }),
        { params: Promise.resolve({ id: "t1" }) },
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatch(/Validation failed/);
    });

    it("returns 404 for unknown trip POD", async () => {
      const { prisma } = jest.requireMock("@/lib/prisma") as {
        prisma: { trip: { findUnique: jest.Mock } };
      };
      prisma.trip.findUnique.mockResolvedValue(null);
      const { register: __reg_POST_trips__id_pod } = await import("../nest/generated/trips__id_pod");
      const POST = (req?: Request, _params?: unknown) => invokeRegistered(__reg_POST_trips__id_pod, req ?? new Request("http://localhost/api/trips/x/pod"));
      const res = await POST(
        new Request("http://localhost/api/trips/missing/pod", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ recipient: "Ali" }),
        }),
        { params: Promise.resolve({ id: "missing" }) },
      );
      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toMatch(/Trip not found/);
    });
  });

  describe("fuel report", () => {
    it("rejects non-positive liters", async () => {
      const { register: __reg_POST_trips__id_fuel_report } = await import("../nest/generated/trips__id_fuel-report");
      const POST = (req?: Request, _params?: unknown) => invokeRegistered(__reg_POST_trips__id_fuel_report, req ?? new Request("http://localhost/api/trips/x/fuel-report"));
      const res = await POST(
        new Request("http://localhost/api/trips/t1/fuel-report", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ liters: 0, cost: 10 }),
        }),
        { params: Promise.resolve({ id: "t1" }) },
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatch(/Validation failed/);
    });

    it("returns 404 for fuel report on unknown trip", async () => {
      const { prisma } = jest.requireMock("@/lib/prisma") as {
        prisma: { trip: { findUnique: jest.Mock } };
      };
      prisma.trip.findUnique.mockResolvedValue(null);
      const { register: __reg_POST_trips__id_fuel_report } = await import("../nest/generated/trips__id_fuel-report");
      const POST = (req?: Request, _params?: unknown) => invokeRegistered(__reg_POST_trips__id_fuel_report, req ?? new Request("http://localhost/api/trips/x/fuel-report"));
      const res = await POST(
        new Request("http://localhost/api/trips/missing/fuel-report", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ liters: 45.5, cost: 68.25 }),
        }),
        { params: Promise.resolve({ id: "missing" }) },
      );
      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error).toMatch(/Trip not found/);
    });
  });
});
