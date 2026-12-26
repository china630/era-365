import crypto from "node:crypto";
import { UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { UserRole } from "@erafinance/database";
import { AuthService } from "./auth.service";

describe("AuthService unified staff login", () => {
  const orchUserId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const orgId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

  function build() {
    const prisma = {
      user: {
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
      },
      organizationMembership: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      organization: {
        findUnique: jest.fn(),
      },
    };
    const controlPlane = {
      verifyStaffCredentials: jest.fn(),
      loginWithPasswordTokens: jest.fn(),
      resolveStaffUserByEmail: jest.fn(),
    };
    let signCount = 0;
    const jwt = {
      signAsync: jest.fn().mockImplementation(async () => {
        signCount += 1;
        return signCount % 2 === 1 ? "erp-access" : "erp-refresh";
      }),
    };
    const config = {
      get: jest.fn((key: string) => {
        if (key === "ERA_JWT_SECRET") return "test-secret-min-32-chars-long!!"; // secrets-scan:allow test fixture ERA_JWT_SECRET
        if (key === "JWT_REFRESH_SECRET") return "test-refresh-min-32-chars-long!!"; // secrets-scan:allow test fixture JWT_REFRESH_SECRET
        if (key === "JWT_REFRESH_EXPIRES") return "7d";
        return undefined;
      }),
      getOrThrow: jest.fn((key: string) => {
        const v = (config.get as jest.Mock)(key);
        if (v === undefined) throw new Error(`missing ${key}`);
        return v;
      }),
    } as unknown as ConfigService;
    const service = new AuthService(
      prisma as never,
      jwt as unknown as JwtService,
      config,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      controlPlane as never,
      {} as never,
    );
    jest
      .spyOn(service as any, "resolveOrProvisionControlPlaneOrg")
      .mockResolvedValue({ id: orgId, name: "Org", currency: "AZN" });
    jest.spyOn(service as any, "listOrganizationsForUser").mockResolvedValue([]);
    jest.spyOn(service as any, "userMayViewAnyHoldingReport").mockResolvedValue(false);
    jest.spyOn(service as any, "ensureOrgMembership").mockResolvedValue(undefined);
    return { service, prisma, controlPlane, jwt };
  }

  it("login verifies orchestrator credentials and omits legacy local password path", async () => {
    const { service, prisma, controlPlane, jwt } = build();
    controlPlane.verifyStaffCredentials.mockResolvedValue({
      userId: orchUserId,
      email: "staff@example.com",
      sessionVersion: 2,
      memberships: [],
      active: {
        organizationId: orgId,
        role: "OWNER",
        roles: ["OWNER"],
        isOwner: true,
        permissions: ["api:ledger.post"],
        financeRole: "OWNER",
      },
    });
    controlPlane.loginWithPasswordTokens.mockResolvedValue({
      accessToken: "cp-access",
      refreshToken: "cp-refresh",
    });
    const staffRow = {
      id: orchUserId,
      email: "staff@example.com",
      sessionVersion: 2,
      passwordHash: "sso:no-password",
      isSuperAdmin: false,
      firstNameCipher: null,
      lastNameCipher: null,
      fullNameCipher: null,
      avatarUrl: null,
      phone: null,
      locale: "AZ" as const,
    };
    prisma.user.findUnique.mockResolvedValue(staffRow);
    prisma.user.findUniqueOrThrow.mockResolvedValue(staffRow);
    prisma.user.update.mockResolvedValue(staffRow);
    prisma.organizationMembership.findUnique.mockResolvedValue({
      userId: orchUserId,
      organizationId: orgId,
      role: UserRole.OWNER,
    });
    jwt.signAsync
      .mockResolvedValueOnce("erp-access")
      .mockResolvedValueOnce("erp-refresh");

    const out = await service.login({
      email: "staff@example.com",
      password: "secret",
    });

    expect(controlPlane.verifyStaffCredentials).toHaveBeenCalled();
    expect(out.accessToken).toBe("erp-access");
    expect(out.cpAccessToken).toBe("cp-access");
    expect(out.user).toBeTruthy();
  });

  it("rejects when local email row id diverges from orchestrator user id", async () => {
    const { service, prisma, controlPlane } = build();
    controlPlane.verifyStaffCredentials.mockResolvedValue({
      userId: orchUserId,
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
    prisma.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        email: "staff@example.com",
      });

    await expect(
      service.login({ email: "staff@example.com", password: "x" }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});