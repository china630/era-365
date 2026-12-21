import { UnauthorizedException } from "@nestjs/common";
import { BuyerPortalController } from "./buyer-portal.controller";

const ORG = "44444444-4444-4444-8444-444444444444";
const ADMIN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("BuyerPortalController invite auth", () => {
  const previous = {
    orchestrator: process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN,
    controlPlane: process.env.CONTROL_PLANE_SERVICE_TOKEN,
    satellite: process.env.SATELLITE_EVENT_SERVICE_TOKEN,
  };

  beforeEach(() => {
    process.env.ORCHESTRATOR_INTERNAL_SERVICE_TOKEN = "test-service-token-placeholder";
    process.env.CONTROL_PLANE_SERVICE_TOKEN = "test-service-token-placeholder";
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = "test-service-token-placeholder";
  });

  afterEach(() => {
    restoreEnv("ORCHESTRATOR_INTERNAL_SERVICE_TOKEN", previous.orchestrator);
    restoreEnv("CONTROL_PLANE_SERVICE_TOKEN", previous.controlPlane);
    restoreEnv("SATELLITE_EVENT_SERVICE_TOKEN", previous.satellite);
  });

  it("rejects a deactivated admin whose old token still says ADMIN", async () => {
    const jwt = {
      verifyAsync: jest.fn().mockResolvedValue({
        sub: ADMIN,
        organizationId: ORG,
        role: "ADMIN",
        isSuperAdmin: false,
      }),
    };
    const prisma = {
      organizationMembership: {
        findUnique: jest.fn().mockResolvedValue({
          deletedAt: new Date("2026-12-14T00:00:00.000Z"),
        }),
      },
    };
    const service = { invite: jest.fn() };
    const controller = new BuyerPortalController(
      service as never,
      jwt as never,
      prisma as never,
    );

    await expect(
      controller.invite("Bearer old-admin-token", undefined, {
        organizationId: ORG,
        email: "buyer@example.com",
        voen: "1234567890",
        financeCounterpartyId: "cp-1",
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.organizationMembership.findUnique).toHaveBeenCalledWith({
      where: {
        userId_organizationId: { userId: ADMIN, organizationId: ORG },
      },
      select: { deletedAt: true },
    });
    expect(service.invite).not.toHaveBeenCalled();
  });

  it("allows an admin whose membership is still active", async () => {
    const jwt = {
      verifyAsync: jest.fn().mockResolvedValue({
        sub: ADMIN,
        organizationId: ORG,
        role: "ADMIN",
        isSuperAdmin: false,
      }),
    };
    const prisma = {
      organizationMembership: {
        findUnique: jest.fn().mockResolvedValue({ deletedAt: null }),
      },
    };
    const service = { invite: jest.fn().mockResolvedValue({ ok: true }) };
    const controller = new BuyerPortalController(
      service as never,
      jwt as never,
      prisma as never,
    );

    await expect(
      controller.invite("Bearer admin-token", undefined, {
        organizationId: ORG,
        email: "buyer@example.com",
        voen: "1234567890",
        financeCounterpartyId: "cp-1",
      }),
    ).resolves.toEqual({ ok: true });
  });
});

function restoreEnv(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
