import { describe, expect, it } from "vitest";
import {
  staffSessionCookieAttributes,
  staffSessionCookieName,
  staffSessionJwtClaimsSchema,
  verifyStaffCredentialsRequestSchema,
  verifyStaffCredentialsResponseSchema,
} from "./staff-session";

describe("@era/contracts staff session", () => {
  it("maps service keys to era_<service>_session cookie names", () => {
    expect(staffSessionCookieName("orchestrator")).toBe("era_orchestrator_session");
    expect(staffSessionCookieName("finance_core")).toBe("era_finance_session");
    expect(staffSessionCookieName("industry_clinic")).toBe("era_clinic_session");
    expect(staffSessionCookieName("industry_fnb_pos")).toBe("era_fnb_session");
  });

  it("enforces httpOnly Lax path cookie contract", () => {
    const attrs = staffSessionCookieAttributes({ production: true, maxAgeSec: 3600 });
    expect(attrs).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: true,
      maxAge: 3600,
    });
  });

  it("validates staff JWT claim shape", () => {
    const claims = staffSessionJwtClaimsSchema.parse({
      sub: "00000000-0000-4000-8000-000000000001",
      email: "staff@example.com",
      organizationId: "00000000-0000-4000-8000-000000000002",
      role: "ADMIN",
      roles: ["ADMIN"],
      isOwner: false,
      permissions: ["api:foo.read"],
      sessionVersion: 2,
    });
    expect(claims.sessionVersion).toBe(2);
  });

  it("accepts verify-credentials identifier login", () => {
    const req = verifyStaffCredentialsRequestSchema.parse({
      identifier: "reception",
      password: "fixture-password",
      organizationId: "00000000-0000-4000-8000-000000000002",
    });
    expect(req.identifier).toBe("reception");
  });

  it("validates verify-credentials response", () => {
    const row = verifyStaffCredentialsResponseSchema.parse({
      userId: "00000000-0000-4000-8000-000000000001",
      email: "staff@example.com",
      sessionVersion: 0,
      memberships: [],
      active: {
        organizationId: null,
        role: null,
        roles: [],
        isOwner: false,
        permissions: [],
        financeRole: null,
      },
    });
    expect(row.email).toBe("staff@example.com");
  });
});