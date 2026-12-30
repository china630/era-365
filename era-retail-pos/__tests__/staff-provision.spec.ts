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
    role: { findFirst: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn() },
    user: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "770e8400-e29b-41d4-a716-446655440002",
  enterRequestTenant: jest.fn(),
}));

jest.mock("@/lib/auth/ensure-system-retail-roles", () => ({
  ensureSystemRoles: jest.fn().mockResolvedValue(undefined),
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
    resolveStaffSecret: async (input: {
      pin?: string | null;
      pinHash?: string | null;
    }) => {
      if (input.pinHash?.trim()) return { passwordHash: input.pinHash.trim() };
      if (input.pin?.trim()) return { passwordHash: `salt:${input.pin.trim()}` };
      throw new StaffPinRequiredError();
    },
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

const CP_EMPLOYMENT_ID = "550e8400-e29b-41d4-a716-446655440000";
const ORG_ID = "770e8400-e29b-41d4-a716-446655440002";

describe("retail staff-provision", () => {
  const provisionEvent = {
    type: "STAFF_PROVISIONED",
    organizationId: ORG_ID,
    correlationId: "corr-1",
    occurredAt: new Date().toISOString(),
    globalPersonId: "880e8400-e29b-41d4-a716-446655440003",
    payload: {
      cpEmploymentId: CP_EMPLOYMENT_ID,
      satelliteKey: "industry_retail",
      satelliteRole: "CASHIER",
      staffCode: "FINEMP1",
      fullName: "Cash Desk",
      login: "emp-cash",
      pin: TEST_STAFF_PIN,
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue({ id: "role-1", code: "CASHIER" });
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: "00000000-0000-4000-8000-000000000099",
    });
  });

  it("creates a cashier bound to the control-plane employment", async () => {
    const result = await handleStaffProvisionEvent(provisionEvent);
    expect(result).toEqual({
      satelliteUserId: "00000000-0000-4000-8000-000000000099",
    });
    const { prisma } = jest.requireMock("@/lib/prisma");
    const { applyStaffProvisionOrchestratorCredentialSync } = jest.requireMock(
      "@era/satellite-kit",
    );
    expect(applyStaffProvisionOrchestratorCredentialSync).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_ID,
        login: "emp-cash",
        plainPin: TEST_STAFF_PIN,
        mode: "create",
      }),
    );
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          id: "00000000-0000-4000-8000-000000000099",
          organizationId: ORG_ID,
          login: "emp-cash",
          passwordHash: "sso:no-password",
          controlPlaneUserId: "00000000-0000-4000-8000-000000000099",
          cpEmploymentId: CP_EMPLOYMENT_ID,
          roleId: "role-1",
        }),
      }),
    );
  });

  it("looks up the role by the code that arrived", async () => {
    await handleStaffProvisionEvent({
      ...provisionEvent,
      payload: { ...provisionEvent.payload, satelliteRole: "CASHIER" },
    });
    const { prisma } = jest.requireMock("@/lib/prisma");
    expect(prisma.role.findFirst).toHaveBeenCalledWith({
      where: { organizationId: ORG_ID, code: "CASHIER" },
    });
  });

  it("throws when the role row is missing", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.role.findFirst.mockResolvedValue(null);
    await expect(handleStaffProvisionEvent(provisionEvent)).rejects.toBeInstanceOf(
      UnknownSatelliteRoleError,
    );
  });

  it("refuses a login owned by another employment", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "other", cpEmploymentId: "someone-else" });
    await expect(handleStaffProvisionEvent(provisionEvent)).rejects.toBeInstanceOf(
      SatelliteLoginTakenError,
    );
  });

  it("rejects manager promotion without password before updating the user", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    const { applyStaffProvisionOrchestratorCredentialSync } = jest.requireMock(
      "@era/satellite-kit",
    );
    prisma.role.findFirst.mockResolvedValue({ id: "role-mgr", code: "RETAIL_MANAGER" });
    const orchId = "00000000-0000-4000-8000-000000000099";
    prisma.user.findFirst.mockResolvedValue({
      id: orchId,
      roleId: "role-cash",
      controlPlaneUserId: orchId,
    });
    prisma.role.findUnique.mockResolvedValue({ code: "CASHIER" });
    applyStaffProvisionOrchestratorCredentialSync.mockRejectedValueOnce(
      Object.assign(new Error("Manager promotion requires a new complex password in the same request (minimum 8 characters, not a 4–8 digit PIN)"), {
        status: 400,
        code: "MANAGER_PROMOTION_PASSWORD_REQUIRED",
        name: "StaffCredentialValidationError",
      }),
    );
    await expect(
      handleStaffProvisionEvent({
        ...provisionEvent,
        payload: {
          ...provisionEvent.payload,
          satelliteRole: "RETAIL_MANAGER",
          pin: undefined,
        },
      }),
    ).rejects.toMatchObject({ code: "MANAGER_PROMOTION_PASSWORD_REQUIRED" });
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("disables the user on STAFF_DEACTIVATED", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findFirst.mockResolvedValue({ id: "user-1" });
    const result = await handleStaffProvisionEvent({
      type: "STAFF_DEACTIVATED",
      organizationId: ORG_ID,
      correlationId: "corr-2",
      occurredAt: new Date().toISOString(),
      payload: {
        cpEmploymentId: CP_EMPLOYMENT_ID,
        satelliteKey: "industry_retail",
        staffCode: "FINEMP1",
        satelliteUserId: "user-1",
        roleBindingId: "660e8400-e29b-41d4-a716-446655440099",
      },
    });
    expect(result).toEqual({ ok: true });
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { status: "DISABLED" },
    });
  });
});
