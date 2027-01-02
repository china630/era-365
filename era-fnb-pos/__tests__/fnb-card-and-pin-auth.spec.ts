import { randomBytes } from "node:crypto";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    staffRoster: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    fnbSetting: { findFirst: jest.fn() },
  },
}));

jest.mock("@/lib/staff-outlet-access.service", () => ({
  hasStaffOutletAccess: jest.fn(async () => true),
}));

jest.mock("@era/satellite-kit", () => ({
  orchestratorStaffAuthClientFromEnv: jest.fn(() => ({})),
  resolveLinkedStaffUserByCpEmployment: jest.fn(async () => ({ login: "mgr1" })),
  verifyRosterPinWithOrchestrator: jest.fn(
    async ({ pin }: { pin: string }) => pin === TEST_STAFF_PIN,
  ),
}));

jest.mock("@/lib/staff-roster-login", () => ({
  resolveActiveStaffByLogin: jest.fn(),
}));

jest.mock("@/lib/staff-roster-permissions", () => ({
  resolveStaffPermissionsForRoster: jest.fn(async (_org: string, staffId: string) =>
    staffId === "staff-mgr" ? ["api:tickets.void"] : ["api:tickets.floor"],
  ),
}));

jest.mock("@/lib/fnb-settings", () => ({
  getFnbSetting: jest.fn(async () => "card_and_pin"),
}));

import { prisma } from "@/lib/prisma";
import { hashAccessCard } from "@/lib/access-card/hash";
import { authenticateStaffAccessCardAndPin } from "@/lib/access-card/service";
import { verifyManagerForOperation } from "@/lib/services/manager-verify-for-operation.service";
import { resolveActiveStaffByLogin } from "@/lib/staff-roster-login";
import {
  orchestratorStaffAuthClientFromEnv,
  verifyRosterPinWithOrchestrator,
} from "@era/satellite-kit";

const ORG = "org-nafta";
const OUTLET = "out-1";
const TEST_STAFF_PIN = "482917"; // secrets-scan:allow test staff PIN fixture
const WAITER_CARD = ";6689006936?";
const MGR_CARD = ";4111111111111111=25121010000000000000?";

function waiterStaff(partial: Record<string, unknown> = {}) {
  return {
    id: "staff-waiter",
    organizationId: ORG,
    staffCode: "W1",
    fullName: "Waiter",
    pinRole: "WAITER",
    active: true,
    pinFailCount: 0,
    pinLockedUntil: null,
    cpEmploymentId: "emp-w",
    accessCardHash: hashAccessCard(ORG, "6689006936"),
    accessCardLast4: "6936",
    ...partial,
  };
}

function managerStaff(partial: Record<string, unknown> = {}) {
  return {
    id: "staff-mgr",
    organizationId: ORG,
    staffCode: "M1",
    fullName: "Manager",
    pinRole: "MANAGER",
    active: true,
    pinFailCount: 0,
    pinLockedUntil: null,
    cpEmploymentId: "emp-m",
    accessCardHash: hashAccessCard(ORG, "4111111111111111"),
    accessCardLast4: "1111",
    ...partial,
  };
}

describe("card_and_pin staff auth", () => {
  beforeEach(() => {
    process.env.AUTH_JWT_SECRET = randomBytes(24).toString("hex");
    jest.clearAllMocks();
  });

  it("accepts card + correct PIN", async () => {
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue(waiterStaff());
    const result = await authenticateStaffAccessCardAndPin({
      organizationId: ORG,
      outletId: OUTLET,
      payload: WAITER_CARD,
      pin: TEST_STAFF_PIN,
    });
    expect(result.ok).toBe(true);
  });

  it("rejects card + wrong PIN and counts failure", async () => {
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue(waiterStaff({ pinFailCount: 1 }));
    (prisma.staffRoster.update as jest.Mock).mockResolvedValue({});
    const wrongPin = randomBytes(4).toString("hex").slice(0, 6);
    const result = await authenticateStaffAccessCardAndPin({
      organizationId: ORG,
      outletId: OUTLET,
      payload: WAITER_CARD,
      pin: wrongPin,
    });
    expect(result).toEqual({ ok: false, status: 401, error: "INVALID_LOGIN_OR_PIN" });
    expect(prisma.staffRoster.update).toHaveBeenCalled();
  });

  it("rejects unknown card", async () => {
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(
      authenticateStaffAccessCardAndPin({
        organizationId: ORG,
        outletId: OUTLET,
        payload: WAITER_CARD,
        pin: TEST_STAFF_PIN,
      }),
    ).resolves.toEqual({ ok: false, status: 401, error: "CARD_UNKNOWN" });
  });

  it("manager approval accepts manager card + PIN", async () => {
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue(managerStaff());
  const result = await verifyManagerForOperation({
      organizationId: ORG,
      outletId: OUTLET,
      operationType: "VOID_LINE",
      managerPin: TEST_STAFF_PIN,
      managerCard: MGR_CARD,
    });
    expect(result.staffRosterId).toBe("staff-mgr");
    expect(orchestratorStaffAuthClientFromEnv).toHaveBeenCalled();
    expect(verifyRosterPinWithOrchestrator).toHaveBeenCalled();
  });

  it("manager approval rejects waiter card + PIN", async () => {
    (prisma.staffRoster.findFirst as jest.Mock).mockResolvedValue(waiterStaff());
    await expect(
      verifyManagerForOperation({
        organizationId: ORG,
        outletId: OUTLET,
        operationType: "VOID_LINE",
        managerPin: TEST_STAFF_PIN,
        managerCard: WAITER_CARD,
      }),
    ).rejects.toMatchObject({ code: "INVALID_MANAGER_PIN" });
  });

  it("PIN-only manager path stays on card_or_pin via login", async () => {
    const { getFnbSetting } = await import("@/lib/fnb-settings");
    (getFnbSetting as jest.Mock).mockResolvedValueOnce("card_or_pin");
    (resolveActiveStaffByLogin as jest.Mock).mockResolvedValue({
      ok: true,
      staff: managerStaff(),
    });
    const result = await verifyManagerForOperation({
      organizationId: ORG,
      outletId: OUTLET,
      operationType: "VOID_LINE",
      managerLogin: "mgr1",
      managerPin: TEST_STAFF_PIN,
    });
    expect(result.login).toBe("mgr1");
  });
});