jest.mock("@era/satellite-kit", () => ({
  runWithSatelliteTenant: async (_ctx: unknown, fn: () => unknown) => fn(),
  readSatelliteStaffSession: jest.fn(async () => null),
}));

import { register as __reg_GET_health } from "../nest/generated/health";
import { invokeRegistered } from "./nest-route";
const GET = (req?: Request, _params?: unknown) => invokeRegistered(__reg_GET_health, req ?? new Request("http://localhost/api/health"));

describe("GET /api/health", () => {
  it("returns ok payload", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.service).toBe("string");
  });
});
