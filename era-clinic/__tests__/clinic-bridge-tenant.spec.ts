import { HttpException } from "@nestjs/common";
import { runWithStaffTenantIfPresent, withClinicHttp } from "../nest/bridge";

const activate = jest.fn();

jest.mock("@era/satellite-kit/nest", () => ({
  SatelliteStaffSessionGuard: jest.fn().mockImplementation(() => ({
    canActivate: (...args: unknown[]) => activate(...args),
  })),
  SATELLITE_STAFF_SESSION: Symbol("satelliteStaffSession"),
}));

jest.mock("@/lib/api-utils", () => ({
  handleRouteError: jest.fn(),
  enrichClinicStaffSession: jest.fn(async (s: unknown) => s),
  loadClinicSessionUser: jest.fn(),
  runWithBoundClinicSession: jest.fn((_s: unknown, fn: () => Promise<unknown>) => fn()),
}));

describe("clinic bridge tenant guard", () => {
  const req = { originalUrl: "/api/health", url: "/api/health", method: "GET" };

  beforeEach(() => {
    activate.mockReset();
  });

  it("runs without tenant when staff session is missing (401)", async () => {
    activate.mockRejectedValue(new HttpException("Unauthorized", 401));
    const ran = await runWithStaffTenantIfPresent(req, async () => "public");
    expect(ran).toBe("public");
  });

  it("does not swallow non-401 guard failures", async () => {
    activate.mockRejectedValue(new HttpException("Billing blocked", 402));
    await expect(
      runWithStaffTenantIfPresent(req, async () => "public"),
    ).rejects.toMatchObject({ status: 402 });
  });

  it("propagates unexpected errors from the staff guard", async () => {
    activate.mockRejectedValue(new Error("database unavailable"));
    await expect(
      runWithStaffTenantIfPresent(req, async () => "public"),
    ).rejects.toThrow("database unavailable");
  });

  it("withClinicHttp returns 401 without staff session", async () => {
    activate.mockRejectedValue(new HttpException("Unauthorized", 401));
    await expect(withClinicHttp(req, async () => "staff")).rejects.toMatchObject({ status: 401 });
  });
});