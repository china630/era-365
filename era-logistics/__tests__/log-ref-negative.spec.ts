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
    financeHsTariffPreview: jest.fn(),
    financeFxPreview: jest.fn(),
  };
});

describe("Logistics reference / customs negative paths (AC-LOG-REF)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("HS preview", () => {
    it("rejects HS code shorter than 4 chars", async () => {
      const { register: __reg_GET_hs_preview } = await import("../nest/generated/hs-preview");
      const GET = (req?: Request, _params?: unknown) => invokeRegistered(__reg_GET_hs_preview, req ?? new Request("http://localhost/api/hs-preview"));
      const res = await GET(
        new Request("http://localhost/api/hs-preview?code=12"),
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatch(/Validation failed/);
    });

    it("surfaces Finance HS preview failure (not silent success)", async () => {
      const kit = jest.requireMock("@era/satellite-kit") as {
        financeHsTariffPreview: jest.Mock;
      };
      kit.financeHsTariffPreview.mockRejectedValue(
        new Error("HS preview unavailable"),
      );
      const { register: __reg_GET_hs_preview } = await import("../nest/generated/hs-preview");
      const GET = (req?: Request, _params?: unknown) => invokeRegistered(__reg_GET_hs_preview, req ?? new Request("http://localhost/api/hs-preview"));
      const res = await GET(
        new Request("http://localhost/api/hs-preview?code=8703"),
      );
      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.error).toMatch(/HS preview unavailable/);
    });
  });

  describe("FX preview", () => {
    it("rejects missing from currency", async () => {
      const { register: __reg_GET_fx_preview } = await import("../nest/generated/fx-preview");
      const GET = (req?: Request, _params?: unknown) => invokeRegistered(__reg_GET_fx_preview, req ?? new Request("http://localhost/api/fx-preview"));
      const res = await GET(
        new Request("http://localhost/api/fx-preview?amount=100"),
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toMatch(/Validation failed/);
    });

    it("surfaces Finance FX preview failure (not silent success)", async () => {
      const kit = jest.requireMock("@era/satellite-kit") as {
        financeFxPreview: jest.Mock;
      };
      kit.financeFxPreview.mockRejectedValue(
        new Error(
          "FX preview unavailable (orchestrator platform catalog — check ORCHESTRATOR_URL and SATELLITE_EVENT_SERVICE_TOKEN)",
        ),
      );
      const { register: __reg_GET_fx_preview } = await import("../nest/generated/fx-preview");
      const GET = (req?: Request, _params?: unknown) => invokeRegistered(__reg_GET_fx_preview, req ?? new Request("http://localhost/api/fx-preview"));
      const res = await GET(
        new Request("http://localhost/api/fx-preview?from=USD&amount=100"),
      );
      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.error).toMatch(/FX preview unavailable/);
    });
  });
});
