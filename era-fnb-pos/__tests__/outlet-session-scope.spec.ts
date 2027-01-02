import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { listOutletsVisibleToSession } from "@/lib/outlet-session-scope";
import { resolveReportOutletForSession } from "@/lib/fnb-report-outlet-scope";

jest.mock("@/lib/staff-outlet-access.service", () => ({
  hasStaffOutletAccess: jest.fn(),
  listActiveStaffOutletIds: jest.fn().mockResolvedValue(["out-b", "out-c"]),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    outlet: {
      findMany: jest.fn().mockResolvedValue([
        { id: "out-a" },
        { id: "out-b" },
        { id: "out-c" },
      ]),
    },
  },
}));

const OUTLETS = ["out-a", "out-b", "out-c"];

function passwordSession(
  partial: Partial<SatelliteStaffSessionPayload> &
    Pick<SatelliteStaffSessionPayload, "login" | "role">,
): SatelliteStaffSessionPayload {
  return {
    organizationId: "org-1",
    sub: partial.login,
    permissions: [],
    pin: false,
    ...partial,
  } as SatelliteStaffSessionPayload;
}

describe("listOutletsVisibleToSession", () => {
  it("returns all outlets for BUSINESS_OWNER with empty permissions (bypass)", async () => {
    const session = passwordSession({
      login: "owner",
      role: "BUSINESS_OWNER",
      permissions: [],
    });
    await expect(listOutletsVisibleToSession(session, OUTLETS)).resolves.toEqual(
      OUTLETS,
    );
  });

  it("returns all outlets for org owner via isOwner with empty permissions", async () => {
    const session = passwordSession({
      login: "owner2",
      role: "CUSTOM",
      isOwner: true,
      permissions: [],
    });
    await expect(listOutletsVisibleToSession(session, OUTLETS)).resolves.toEqual(
      OUTLETS,
    );
  });

  it("returns all outlets for platform super-admin SSO with empty permissions", async () => {
    const prev = process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    process.env.PLATFORM_SUPER_ADMIN_EMAILS = "super@example.com";
    try {
      const session = passwordSession({
        login: "super@example.com",
        email: "super@example.com",
        role: "FB_MANAGER",
        permissions: [],
      });
      await expect(
        listOutletsVisibleToSession(session, OUTLETS),
      ).resolves.toEqual(OUTLETS);
    } finally {
      if (prev === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
      else process.env.PLATFORM_SUPER_ADMIN_EMAILS = prev;
    }
  });

  it("returns all outlets for manager with admin:outlet_bind", async () => {
    const session = passwordSession({
      login: "mgr",
      role: "FB_MANAGER",
      permissions: [PERMISSIONS.OUTLET_BIND],
    });
    await expect(listOutletsVisibleToSession(session, OUTLETS)).resolves.toEqual(
      OUTLETS,
    );
  });

  it("returns only session outlet for plain staff without outlet_bind", async () => {
    const session = passwordSession({
      login: "waiter",
      role: "FB_WAITER",
      permissions: [PERMISSIONS.SCREEN_FLOOR],
      outletId: "out-b",
    });
    await expect(listOutletsVisibleToSession(session, OUTLETS)).resolves.toEqual(
      ["out-b"],
    );
  });

  it("returns first outlet when staff lacks bind and has no focus outlet", async () => {
    const session = passwordSession({
      login: "waiter2",
      role: "FB_WAITER",
      permissions: [PERMISSIONS.SCREEN_FLOOR],
    });
    await expect(listOutletsVisibleToSession(session, OUTLETS)).resolves.toEqual(
      ["out-a"],
    );
  });

  it("PIN session is limited to staff_outlet_access rows", async () => {
    const session = passwordSession({
      login: "pin-waiter",
      role: "FB_WAITER",
      pin: true,
      sub: "staff-uuid",
      permissions: waiterPermissionsStub(),
    });
    await expect(listOutletsVisibleToSession(session, OUTLETS)).resolves.toEqual(
      ["out-b", "out-c"],
    );
  });

  it("PIN BUSINESS_OWNER does not bypass — outlet list follows staff access", async () => {
    const session = passwordSession({
      login: "pin-owner",
      role: "BUSINESS_OWNER",
      isOwner: true,
      pin: true,
      sub: "staff-owner",
      permissions: [],
    });
    await expect(listOutletsVisibleToSession(session, OUTLETS)).resolves.toEqual(
      ["out-b", "out-c"],
    );
  });
});

function waiterPermissionsStub(): string[] {
  return [PERMISSIONS.SCREEN_FLOOR, PERMISSIONS.TICKETS_LINES];
}

describe("resolveReportOutletForSession canPickOutlet", () => {
  it("allows outlet pick for owner without admin:outlet_bind in JWT", async () => {
    const session = passwordSession({
      login: "owner",
      role: "BUSINESS_OWNER",
      permissions: [],
    });
    const resolved = await resolveReportOutletForSession({ session });
    expect(resolved.ok).toBe(true);
    if (resolved.ok) {
      expect(resolved.canPickOutlet).toBe(true);
    }
  });

  it("denies outlet pick for plain waiter", async () => {
    const session = passwordSession({
      login: "waiter",
      role: "FB_WAITER",
      permissions: [PERMISSIONS.SCREEN_SALES],
      outletId: "out-a",
    });
    const resolved = await resolveReportOutletForSession({ session });
    expect(resolved.ok).toBe(true);
    if (resolved.ok) {
      expect(resolved.canPickOutlet).toBe(false);
    }
  });
});