import {
  mintMaintenanceBypassCookieValue,
  parseMaintenanceBypassCookie,
} from "./maintenance-bypass";

describe("maintenance bypass cookie", () => {
  const secret = "test-maintenance-bypass-secret";

  beforeEach(() => {
    process.env.MAINTENANCE_BYPASS_SECRET = secret;
  });

  afterEach(() => {
    delete process.env.MAINTENANCE_BYPASS_SECRET;
  });

  it("round-trips a valid signed cookie", () => {
    const now = 1_700_000_000;
    const raw = mintMaintenanceBypassCookieValue("user-1", now, secret);
    expect(raw).toBeTruthy();
    const parsed = parseMaintenanceBypassCookie(raw!, now + 10, secret);
    expect(parsed).toEqual({ userId: "user-1", exp: now + 12 * 60 * 60 });
  });

  it("rejects tampered signature", () => {
    const now = 1_700_000_000;
    const raw = mintMaintenanceBypassCookieValue("user-1", now, secret)!;
    const dot = raw!.lastIndexOf(".");
    const bad = `${raw!.slice(0, dot + 1)}${"0".repeat(64)}`;
    expect(parseMaintenanceBypassCookie(bad, now + 10, secret)).toBeNull();
  });

  it("rejects expired cookie", () => {
    const now = 1_700_000_000;
    const raw = mintMaintenanceBypassCookieValue("user-1", now, secret)!;
    expect(parseMaintenanceBypassCookie(raw, now + 12 * 60 * 60 + 1, secret)).toBeNull();
  });
});