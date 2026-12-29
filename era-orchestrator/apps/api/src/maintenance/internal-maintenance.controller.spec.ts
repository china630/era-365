import { InternalMaintenanceController } from "./internal-maintenance.controller";
import { maintenanceBypassSecret, mintMaintenanceBypassCookieValue } from "./maintenance-bypass";

describe("InternalMaintenanceController forwardAuth", () => {
  const controller = new InternalMaintenanceController();

  function mockRes() {
    const res: {
      statusCode?: number;
      body?: unknown;
      headers: Record<string, string>;
      status: (n: number) => typeof res;
      json: (b: unknown) => void;
      type: (t: string) => typeof res;
      send: (b: string) => void;
      setHeader: (k: string, v: string) => void;
    } = {
      headers: {},
      status(n: number) {
        res.statusCode = n;
        return res;
      },
      json(b: unknown) {
        res.body = b;
      },
      type() {
        return res;
      },
      send(b: string) {
        res.body = b;
      },
      setHeader(k: string, v: string) {
        res.headers[k] = v;
      },
    };
    return res;
  }

  beforeEach(() => {
    process.env.MAINTENANCE_BYPASS_SECRET = "forward-auth-spec-secret";
    delete process.env.ERA_SSO_SHARED_SECRET;
  });

  it("returns 503 maintenance JSON for forged bypass cookie", () => {
    const req = {
      headers: { cookie: "era_maint_bypass=forged", accept: "application/json" },
      path: "/v1/internal/maintenance/forward-auth",
    } as never;
    const res = mockRes();
    controller.forwardAuth(req, res as never);
    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual(
      expect.objectContaining({ code: "MAINTENANCE_MODE" }),
    );
  });

  it("returns 200 for valid bypass cookie", () => {
    const raw = mintMaintenanceBypassCookieValue("u1")!;
    const req = {
      headers: { cookie: `era_maint_bypass=${raw}` },
      path: "/v1/internal/maintenance/forward-auth",
    } as never;
    const res = mockRes();
    controller.forwardAuth(req, res as never);
    expect(res.statusCode).toBe(200);
    expect(maintenanceBypassSecret()).toBe("forward-auth-spec-secret");
  });
});