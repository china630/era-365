import { randomBytes } from "crypto";
import {
  handleStaffProvisionEvent,
  SatelliteLoginTakenError,
  UnknownSatelliteRoleError,
} from "@/lib/staff-provision";

/** Per-run PIN — not a product default. */
const TEST_STAFF_PIN = randomBytes(3).toString("hex").replace(/\D/g, "").padEnd(6, "7").slice(0, 6);

jest.mock("@era/satellite-kit", () => {
  const provision = jest.requireActual(
    "../../packages/satellite-kit/src/auth/staff-provision-apply-local-user.ts",
  ) as Record<string, unknown>;
  const provisionKeys = jest.requireActual(
    "../../packages/satellite-kit/src/auth/staff-provision-user-keys.ts",
  ) as Record<string, unknown>;
  const deactivateTarget = jest.requireActual(
    "../../packages/satellite-kit/src/auth/staff-provision-deactivate-target.ts",
  ) as Record<string, unknown>;
  const STAFF_CREDENTIAL_CLASS = { STAFF: "STAFF", MANAGER: "MANAGER" } as const;
  function staffCredentialClassForRoleCode(roleCode: string | null | undefined) {
    const code = roleCode?.trim() ?? "";
    if (
      /(?:^|[_-])(ADMIN|MANAGER|DIRECTOR|OWNER|SUPERVISOR|HEAD)(?:$|[_-])/i.test(code) ||
      code === "Manager"
    ) {
      return STAFF_CREDENTIAL_CLASS.MANAGER;
    }
    return STAFF_CREDENTIAL_CLASS.STAFF;
  }
  class StaffPinRequiredError extends Error {
    readonly code = "PIN_REQUIRED";
    constructor(message = "Staff PIN or pinHash is required") {
      super(message);
      this.name = "StaffPinRequiredError";
    }
  }
  return {
    ...provision,
    ...provisionKeys,
    ...deactivateTarget,
    STAFF_CREDENTIAL_CLASS,
    staffCredentialClassForRoleCode,
    StaffPinRequiredError,
    resolveStaffSecret: jest.fn(async (input: { pin?: string | null; pinHash?: string | null }) => {
      if (input.pinHash?.trim()) return { passwordHash: input.pinHash.trim() };
      if (input.pin?.trim()) return { passwordHash: `salt:${input.pin.trim()}` };
      throw new StaffPinRequiredError();
    }),
    upsertOrchestratorStaffAccount: jest.fn(async () => ({
      userId: "00000000-0000-4000-8000-000000000099",
      sessionVersion: 0,
    })),
    applyStaffProvisionOrchestratorCredentialSync: jest.fn(async () => ({
      controlPlaneUserId: "00000000-0000-4000-8000-000000000099",
      sessionVersion: 0,
    })),
    syncOrchestratorStaffTierOnRoleChange: jest.fn(async () => ({ sessionVersion: 0 })),
  };
});

jest.mock("@/lib/prisma", () => ({
  prisma: {
    role: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    user: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    staffRoster: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    fnbOrgProfile: {
      findUnique: jest.fn(),
    },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "770e8400-e29b-41d4-a716-446655440002",
  enterRequestTenant: jest.fn(),
}));

jest.mock("@/lib/auth/ensure-system-fnb-roles", () => ({
  ensureSystemFnbRoles: jest.fn(async () => undefined),
  resolveFnbEdition: jest.fn(() => "fnb"),
}));

jest.mock("@/lib/fnb-org-profile", () => ({
  getFnbOrgProfile: jest.fn(async () => ({
    organizationId: "770e8400-e29b-41d4-a716-446655440002",
    edition: "fnb",
    hotelMode: true,
    enabledPresets: ["restaurant"],
    waiterPinPacks: 1,
    activeModules: [],
  })),
}));

const CP_EMPLOYMENT_ID = "550e8400-e29b-41d4-a716-446655440000";
const ORG_ID = "770e8400-e29b-41d4-a716-446655440002";

describe("fnb staff-provision", () => {
  const provisionEvent = {
    type: "STAFF_PROVISIONED",
    organizationId: ORG_ID,
    correlationId: "corr-1",
    occurredAt: new Date().toISOString(),
    globalPersonId: "880e8400-e29b-41d4-a716-446655440003",
    payload: {
      cpEmploymentId: CP_EMPLOYMENT_ID,
      satelliteKey: "industry_fnb_pos",
      satelliteRole: "FB_WAITER",
      staffCode: "FINEMP1",
      fullName: "Waiter One",
      login: "emp-wait",
      pin: TEST_STAFF_PIN,
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue({ id: "role-1", code: "FB_WAITER" });
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: "00000000-0000-4000-8000-000000000099",
    });
    prisma.staffRoster.findFirst.mockResolvedValue(null);
    prisma.staffRoster.create.mockResolvedValue({ id: "roster-1" });
  });

  it("links control_plane_user_id on create when only pinHash and platformUserId are sent", async () => {
    const platformUserId = "00000000-0000-4000-8000-000000000088";
  const pinHash =
      "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    const { applyStaffProvisionOrchestratorCredentialSync } = jest.requireMock("@era/satellite-kit");
    applyStaffProvisionOrchestratorCredentialSync.mockResolvedValueOnce({
      controlPlaneUserId: platformUserId,
      sessionVersion: 1,
    });
    const prismaMock = jest.requireMock("@/lib/prisma").prisma;
    prismaMock.user.create.mockResolvedValueOnce({ id: platformUserId });
    const result = await handleStaffProvisionEvent({
      ...provisionEvent,
      payload: {
        ...provisionEvent.payload,
        pin: undefined,
        pinHash,
        platformUserId,
      },
    });
    expect(result).toEqual({ satelliteUserId: platformUserId });
    expect(applyStaffProvisionOrchestratorCredentialSync).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "create",
        platformUserId,
        plainPin: undefined,
      }),
    );
    expect(prismaMock.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          id: platformUserId,
          controlPlaneUserId: platformUserId,
        }),
      }),
    );
  });

  it("stamps organizationId, pinRole WAITER, SSO User + roster pinHash", async () => {
    const result = await handleStaffProvisionEvent(provisionEvent);
    expect(result).toEqual({
      satelliteUserId: "00000000-0000-4000-8000-000000000099",
    });
    const { prisma } = jest.requireMock("@/lib/prisma");
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          id: "00000000-0000-4000-8000-000000000099",
          organizationId: ORG_ID,
          login: "emp-wait",
          passwordHash: "sso:no-password",
          controlPlaneUserId: "00000000-0000-4000-8000-000000000099",
        }),
      }),
    );
    expect(prisma.role.findFirst).toHaveBeenCalledWith({
      where: { organizationId: ORG_ID, code: "FB_WAITER" },
    });
    expect(prisma.staffRoster.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: ORG_ID,
          staffCode: "FINEMP1",
          pinRole: "WAITER",
          pinHash: `salt:${TEST_STAFF_PIN}`,
        }),
      }),
    );
  });

  it("throws UnknownSatelliteRoleError for unknown CP role", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue(null);
    await expect(
      handleStaffProvisionEvent({
        ...provisionEvent,
        payload: { ...provisionEvent.payload, satelliteRole: "BANANA" },
      }),
    ).rejects.toBeInstanceOf(UnknownSatelliteRoleError);
  });

  it("throws SatelliteLoginTakenError when login belongs to another cpEmploymentId", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "user-other",
        cpEmploymentId: "other-cp-id",
        login: "emp-wait",
      });

    await expect(handleStaffProvisionEvent(provisionEvent)).rejects.toBeInstanceOf(
      SatelliteLoginTakenError,
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("deactivates only satelliteUserId on STAFF_DEACTIVATED", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findFirst.mockResolvedValue({ id: "user-1" });
    await handleStaffProvisionEvent({
      type: "STAFF_DEACTIVATED",
      organizationId: ORG_ID,
      correlationId: "corr-2",
      occurredAt: new Date().toISOString(),
      payload: {
        cpEmploymentId: CP_EMPLOYMENT_ID,
        satelliteKey: "industry_fnb_pos",
        staffCode: "FINEMP1",
        satelliteUserId: "user-1",
      },
    });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { status: "INACTIVE" },
    });
    expect(prisma.staffRoster.updateMany).toHaveBeenCalledWith({
      where: { cpEmploymentId: CP_EMPLOYMENT_ID },
      data: { active: false },
    });
  });
});
