import { randomBytes } from "node:crypto";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findMany: jest.fn() },
    staffRoster: { findFirst: jest.fn(), findMany: jest.fn() },
    staffOutletAccess: { findMany: jest.fn() },
    fnbSetting: { findFirst: jest.fn() },
  },
}));

jest.mock("@/lib/fnb-quota", () => ({
  assertPinLoginQuota: jest.fn(),
}));

jest.mock("@/lib/staff-outlet-access.service", () => ({
  hasStaffOutletAccess: jest.fn(async () => true),
}));

jest.mock("@/lib/satellite-audit", () => ({
  recordFbAudit: jest.fn(async () => undefined),
}));

jest.mock("@/lib/pin-clock-in", () => ({
  ensurePinClockInForStaff: jest.fn(async () => undefined),
}));

jest.mock("@/lib/staff-pin-session", () => ({
  mintStaffPinSession: jest.fn(async () => ({
    token: "jwt-token",
    roleCode: "FB_WAITER",
    permissions: ["api:tickets.read"],
    user: { id: "staff-1", login: "anar-1983", fullName: "Anar", role: "FB_WAITER", permissions: [] },
  })),
}));

jest.mock("@era/satellite-kit", () => ({
  orchestratorStaffAuthClientFromEnv: jest.fn(() => ({})),
  resolveLinkedStaffUserByCpEmployment: jest.fn(async () => ({ id: "user-1", login: "anar-1983" })),
  verifyRosterPinWithOrchestrator: jest.fn(async () => true),
}));

jest.mock("@/lib/fnb-org-profile", () => ({
  getFnbOrgProfile: jest.fn(async () => ({ edition: "FULL" })),
}));

jest.mock("@/lib/fnb-roles", () => ({
  findPinRoleByCode: jest.fn(async () => ({ code: "FB_WAITER", permissionsJson: [] })),
}));

jest.mock("@/lib/fnb-auth.service", () => ({
  ensureFnbSystemRoles: jest.fn(async () => undefined),
}));

jest.mock("@/lib/labor-pin", () => ({
  clearStaffPinFailures: jest.fn(async () => undefined),
  findActiveStaffByIdForOrg: jest.fn(),
  pinMatches: jest.fn(async () => ({ ok: false })),
  recordStaffPinFailure: jest.fn(async () => undefined),
}));

import { prisma } from "@/lib/prisma";
import { verifyRosterPinWithOrchestrator } from "@era/satellite-kit";
import { hasStaffOutletAccess } from "@/lib/staff-outlet-access.service";
import {
  authenticateDesktopStaffPin,
  listDesktopStaffForManager,
} from "@/lib/desktop-staff-auth.service";
import { assertDesktopPinStaffSession } from "@/lib/desktop-staff-session-guard";

const ORG = "org-1";
const OUT = "out-xud";

function digitsPin(length: number): string {
  return randomBytes(length).toString("hex").replace(/\D/g, "").padEnd(length, "8").slice(0, length);
}

function roster(partial: Record<string, unknown> = {}) {
  return {
    id: "staff-1",
    organizationId: ORG,
    staffCode: "W001",
    fullName: "Anar",
    pinRole: "WAITER",
    outletId: OUT,
    active: true,
    pinFailCount: 0,
    pinLockedUntil: null,
    cpEmploymentId: "emp-1",
    ...partial,
  };
}

describe("desktop staff PIN auth", () => {
  let goodPin = "";
  let badPin = "";

  beforeEach(() => {
    process.env.AUTH_JWT_SECRET = randomBytes(24).toString("hex");
    goodPin = digitsPin(6);
    badPin = digitsPin(6);
    while (badPin === goodPin) badPin = digitsPin(6);
    jest.clearAllMocks();
  });

  it("accepts login with surrounding spaces and case", async () => {
    (prisma.user.findMany as jest.Mock).mockResolvedValue([
      { id: "u1", login: "anar-1983", cpEmploymentId: "emp-1" },
    ]);
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue(roster());
    const ok = await authenticateDesktopStaffPin({
      organizationId: ORG,
      deviceOutletId: OUT,
      body: { login: "  ANAR-1983  ", pin: goodPin },
      clientIp: "127.0.0.1",
      legacyStaffIdPinEnabled: false,
    });
    expect(ok.ok).toBe(true);
  });

  it("denies staffId login when legacy is disabled", async () => {
    const result = await authenticateDesktopStaffPin({
      organizationId: ORG,
      deviceOutletId: OUT,
      body: { staffId: "staff-1", pin: goodPin },
      clientIp: "127.0.0.1",
      legacyStaffIdPinEnabled: false,
    });
    expect(result).toMatchObject({ ok: false, error: "INVALID_LOGIN_OR_PIN" });
  });

  it("rejects device without outlet binding", async () => {
    const result = await authenticateDesktopStaffPin({
      organizationId: ORG,
      deviceOutletId: null,
      body: { login: "anar-1983", pin: goodPin },
      clientIp: "127.0.0.1",
      legacyStaffIdPinEnabled: false,
    });
    expect(result).toMatchObject({ ok: false, error: "TERMINAL_NO_OUTLET", status: 400 });
  });

  it("maps wrong PIN to INVALID_LOGIN_OR_PIN", async () => {
    (prisma.user.findMany as jest.Mock).mockResolvedValue([
      { id: "u1", login: "anar-1983", cpEmploymentId: "emp-1" },
    ]);
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue(roster());
    (verifyRosterPinWithOrchestrator as jest.Mock).mockResolvedValueOnce(false);
    const result = await authenticateDesktopStaffPin({
      organizationId: ORG,
      deviceOutletId: OUT,
      body: { login: "anar-1983", pin: badPin },
      clientIp: "127.0.0.1",
      legacyStaffIdPinEnabled: false,
    });
    expect(result).toMatchObject({ ok: false, error: "INVALID_LOGIN_OR_PIN", status: 401 });
  });

  it("lists only staff assigned to the outlet", async () => {
    (prisma.staffOutletAccess.findMany as jest.Mock).mockResolvedValue([
      { staffId: "staff-1" },
    ]);
    (prisma.staffRoster.findMany as jest.Mock).mockResolvedValue([
      {
        id: "staff-1",
        staffCode: "W1",
        fullName: "Anar",
        pinRole: "WAITER",
        accessCardHash: null,
        accessCardLast4: null,
      },
    ]);
    const rows = await listDesktopStaffForManager(ORG, OUT);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.fullName).toBe("Anar");
  });
});

describe("assertDesktopPinStaffSession", () => {
  it("rejects session for a different outlet", async () => {
    (hasStaffOutletAccess as jest.Mock).mockResolvedValueOnce(true);
    const denied = await assertDesktopPinStaffSession(
      { organizationId: ORG, outletId: OUT },
      {
        sub: "staff-1",
        login: "anar",
        organizationId: ORG,
        outletId: "out-other",
        pin: true,
        role: "FB_WAITER",
        permissions: [],
      },
    );
    expect(denied?.code).toBe("FORBIDDEN");
  });
});