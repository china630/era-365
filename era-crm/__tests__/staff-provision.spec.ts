import { randomBytes } from "crypto";
import {
  handleStaffProvisionEvent,
  SatelliteLoginTakenError,
  UnknownSatelliteRoleError,
} from "@/lib/staff-provision";

/** Per-run PIN — not a product default. */
const TEST_STAFF_PIN = randomBytes(3).toString("hex").replace(/\D/g, "").padEnd(6, "7").slice(0, 6);

jest.mock("@/lib/prisma", () => ({
  prisma: {
    role: { findFirst: jest.fn() },
    user: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

jest.mock("@/lib/auth/ensure-system-crm-roles", () => ({
  ensureSystemRoles: jest.fn(async () => undefined),
}));

const ORG_ID = "770e8400-e29b-41d4-a716-446655440002";
const CP_EMPLOYMENT_ID = "550e8400-e29b-41d4-a716-446655440000";

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => ORG_ID,
}));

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
      if (input.pin?.trim()) return { passwordHash: `hash:${input.pin.trim()}` };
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

const provisionBase = {
  type: "STAFF_PROVISIONED" as const,
  organizationId: ORG_ID,
  correlationId: "corr-1",
  occurredAt: new Date().toISOString(),
  payload: {
    cpEmploymentId: CP_EMPLOYMENT_ID,
    satelliteKey: "industry_crm",
    satelliteRole: "SALES_AGENT",
    staffCode: "CRM1",
    fullName: "Agent One",
    login: "agent1",
    pin: TEST_STAFF_PIN,
  },
};

describe("CRM staff-provision", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("creates a user when role exists and login is free", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue({ id: "role-1", code: "SALES_AGENT" });
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: "00000000-0000-4000-8000-000000000099",
    });

    const result = await handleStaffProvisionEvent(provisionBase);
    expect(result).toEqual({
      satelliteUserId: "00000000-0000-4000-8000-000000000099",
    });
    expect(prisma.user.create).toHaveBeenCalled();
  });

  it("throws UnknownSatelliteRoleError when role missing", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue(null);
    await expect(
      handleStaffProvisionEvent({
        ...provisionBase,
        payload: { ...provisionBase.payload, satelliteRole: "NOPE" },
      }),
    ).rejects.toBeInstanceOf(UnknownSatelliteRoleError);
  });

  it("throws LOGIN_TAKEN when login belongs to another employment", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue({ id: "role-1", code: "SALES_AGENT" });
    prisma.user.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "u-other",
        cpEmploymentId: "660e8400-e29b-41d4-a716-446655440099",
      });

    await expect(
      handleStaffProvisionEvent({
        ...provisionBase,
        payload: { ...provisionBase.payload, login: "taken" },
      }),
    ).rejects.toBeInstanceOf(SatelliteLoginTakenError);
  });
});
