import fs from "node:fs";
import path from "node:path";
import { UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";

jest.mock("@/lib/services/hotel-auth.service", () => {
  const actual = jest.requireActual("@/lib/services/hotel-auth.service");
  return {
    ...actual,
    authenticateStaffLogin: jest.fn(async () => ({
      ok: false,
      status: 401,
      error: "Invalid credentials",
    })),
  };
});

jest.mock("@/lib/services/night-audit.service", () => ({
  runNightAudit: jest.fn(),
}));

jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  return {
    ...actual,
    runCronForEachTenant: jest.fn(async () => ({ ok: false, status: 401, reason: "cron_secret" })),
  };
});

import { runNightAudit } from "@/lib/services/night-audit.service";
import { AuthLoginController } from "../../nest/native/controllers/auth_login";
import { NightAuditRunController } from "../../nest/native/controllers/night-audit_run";
import { CronAutoBarController } from "../../nest/native/controllers/cron_auto-bar";
import { PublicBookingRatesController } from "../../nest/native/controllers/public_booking_rates";

const ORG = "11111111-1111-4111-8111-111111111111";
const owner = {
  sub: "user-1",
  organizationId: ORG,
  login: "desk",
  email: "desk@example.test",
  role: "NIGHT_AUDIT",
  permissions: [] as string[],
  isOwner: true,
};
const clerk = { ...owner, isOwner: false, role: "FRONT_DESK", permissions: [] as string[] };

const STAFF = new Set([
  "auth_me.ts",
  "auth_session_refresh-permissions.ts",
  "night-audit_eod-reports.ts",
  "night-audit_preview.ts",
  "night-audit_reservation-updates.ts",
  "night-audit_run.ts",
  "night-audit_runs.ts",
  "night-audit_status.ts",
  "night-audit_year-end.ts",
  "notifications.ts",
  "notifications__id_read.ts",
  "notifications_read-all.ts",
  "notifications_unread-count.ts",
]);

function guardContext(url: string, headers: Record<string, string> = {}) {
  const req = {
    method: "POST",
    url,
    originalUrl: url,
    headers,
    get(name: string) {
      return headers[name.toLowerCase()];
    },
  };
  return { switchToHttp: () => ({ getRequest: () => req }) };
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

describe("native auth, public, cron, and night audit controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");

  it("keeps staff desks on the staff guard and leaves auth, cron, and IBE on their own checks", () => {
    expect(hotelAuthKind("/api/auth/login")).toBe("public");
    expect(hotelAuthKind("/api/auth/me")).toBe("public");
    expect(hotelAuthKind("/api/cron/auto-bar")).toBe("cron-secret");
    expect(hotelAuthKind("/api/public/v1/availability")).toBe("ibe-key");
    expect(hotelAuthKind("/api/public/booking/rates")).toBe("public");
    expect(hotelAuthKind("/api/night-audit/run")).toBe("staff");
    const files = fs
      .readdirSync(controllerDir)
      .filter((name) => /^(auth_|public_|cron_|night-audit_|notifications)/.test(name) && name.endsWith(".ts"));
    expect(files.length).toBeGreaterThanOrEqual(24);
    for (const name of files) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("sendRouteError");
      expect(source).not.toContain("enterHotelStaff");
      if (STAFF.has(name)) {
        expect(source).toContain("HotelStaffGuard");
        expect(source).toContain("withHotelTenant");
      } else {
        expect(source).not.toContain("HotelStaffGuard");
      }
    }
    const login = fs.readFileSync(path.join(controllerDir, "auth_login.ts"), "utf8");
    expect(login).toContain("describeLoginHostBinding");
    expect(login).toContain("finishUnifiedStaffLoginCookies");
    expect(login).toContain("authenticateUnifiedIndustryStaffLogin");
    const cron = fs.readFileSync(path.join(controllerDir, "cron_auto-bar.ts"), "utf8");
    expect(cron).toContain('cronSecretEnv: "HOTEL_CRON_SECRET"');
    expect(cron).toContain("addHotelDays(fromKey, 90)");
    expect(cron).toContain('httpRes.status(401).send("Unauthorized")');
    const ibe = fs.readFileSync(path.join(controllerDir, "public_v1_availability.ts"), "utf8");
    expect(ibe).toContain("ibeCorsHeaders");
    expect(ibe).toContain("ibePreflightHeaders");
  });

  it("rejects a missing cron or IBE credential and still admits a bearer", () => {
    const guard = new ApiAccessGuard();
    expect(() => guard.canActivate(guardContext("/api/cron/auto-bar") as never)).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(guardContext("/api/public/v1/bookings") as never)).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(guardContext("/api/night-audit/run") as never)).toThrow(UnauthorizedException);
    expect(
      guard.canActivate(guardContext("/api/cron/auto-bar", { authorization: "Bearer present" }) as never),
    ).toBe(true);
    expect(guard.canActivate(guardContext("/api/auth/login") as never)).toBe(true);
  });

  it("keeps login denial, night-audit permission, cron text 401, and the gone rates dump", async () => {
    const httpRes = {
      headersSent: false,
      statusCode: 200,
      sent: undefined as unknown,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      send(body: unknown) {
        this.sent = body;
        return this;
      },
      json(body: unknown) {
        this.sent = body;
        return this;
      },
      cookie() {
        return this;
      },
    };
    const denied = await asHttp(() =>
      new AuthLoginController().post_0({ body: {}, headers: {}, get() { return undefined; } } as never, httpRes as never),
    );
    expect(denied.status).toBe(401);
    expect(denied.body).toEqual({ error: "Invalid credentials" });

    const audit = await asHttp(() =>
      new NightAuditRunController().post_0({ headers: {}, get() { return undefined; } } as never, clerk as never),
    );
    expect(audit.status).toBe(403);
    expect(audit.body).toEqual({ error: "Forbidden: insufficient permissions" });
    expect(runNightAudit).not.toHaveBeenCalled();

    await new CronAutoBarController().post_0(
      { headers: { authorization: "Bearer present" }, get(name: string) { return name === "authorization" ? "Bearer present" : undefined; } } as never,
      httpRes as never,
    );
    expect(httpRes.statusCode).toBe(401);
    expect(httpRes.sent).toBe("Unauthorized");

    const gone = await asHttp(() => new PublicBookingRatesController().get_0({} as never));
    expect(gone.status).toBe(410);
    expect(gone.body).toEqual(
      expect.objectContaining({ error: "GONE", widget: "b2c_v2_bar" }),
    );
  });
});
