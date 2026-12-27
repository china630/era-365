import { UnauthorizedException } from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { AuthService } from "./auth.service";
import { InternalAuthController } from "./internal-auth.controller";

describe("InternalAuthController verify-credentials", () => {
  const userId = "00000000-0000-4000-8000-000000000010";
  const orgId = "00000000-0000-4000-8000-000000000020";

  function buildService() {
    const passwordHash = bcrypt.hashSync("good-password", 4);
    const prisma = {
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValue({
            id: userId,
            email: "staff@example.com",
            passwordHash,
            isSuperAdmin: false,
            sessionVersion: 3,
          }),
      },
      organizationMembership: {
        findMany: jest.fn().mockResolvedValue([
          {
            userId,
            organizationId: orgId,
            deletedAt: null,
            joinedAt: new Date(),
            role: "ADMIN",
            isHome: true,
            organizationRoleId: null,
          },
        ]),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
      },
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          id: orgId,
          name: "Acme",
          ownerId: userId,
          operatingMode: "STANDALONE",
          parentOrgId: null,
        }),
        findMany: jest.fn().mockResolvedValue([
          {
            id: orgId,
            name: "Acme",
            ownerId: userId,
            operatingMode: "STANDALONE",
            parentOrgId: null,
          },
        ]),
      },
      organizationRole: { findFirst: jest.fn() },
      userStaffPasswordCredential: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    const jwt = {
      signAsync: jest.fn().mockResolvedValue("access.jwt"),
    };
    const config = {
      get: (key: string) => {
        if (key === "ERA_JWT_REFRESH_SECRET") return "refresh-secret";
        if (key === "ERA_JWT_SECRET") return "jwt-secret";
        return undefined;
      },
    };
    const svc = new AuthService(
      prisma as never,
      {} as never,
      jwt as never,
      config as never,
      {} as never,
      {} as never,
    );
    jest.spyOn(svc, "issueAccessToken").mockResolvedValue("access.jwt");
    jest.spyOn(svc, "issueRefreshToken").mockResolvedValue("refresh.jwt");
    return { svc, prisma };
  }

  it("rejects missing service token", () => {
    const { svc } = buildService();
    const ctl = new InternalAuthController(svc);
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = "svc";
    expect(() =>
      ctl.verifyCredentials(
        { email: "staff@example.com", password: "x" },
        undefined,
        undefined,
      ),
    ).toThrow(UnauthorizedException);
  });

  it("returns orchestrator user uuid and sessionVersion", async () => {
    const { svc } = buildService();
    const ctl = new InternalAuthController(svc);
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = "svc";
    const out = await ctl.verifyCredentials(
      { email: "staff@example.com", password: "good-password" },
      "Bearer svc",
      undefined,
    );
    expect(out.userId).toBe(userId);
    expect(out.sessionVersion).toBe(3);
    expect(out.memberships).toHaveLength(1);
  });
});