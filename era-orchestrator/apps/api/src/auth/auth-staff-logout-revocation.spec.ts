import {
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { randomUUID } from "crypto";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import type { EraJwtPayload } from "./jwt-payload.type";
import {
  ORCH_STAFF_ACCESS_COOKIE,
  ORCH_STAFF_REFRESH_COOKIE,
} from "./orch-staff-request-tokens";
import {
  clearStaffSessionRevocationsForTests,
  __setStaffSessionRevocationRedisUnavailableForTests,
} from "./orch-staff-session-revocation";

describe("orchestrator staff logout session revocation", () => {
  const userId = "00000000-0000-4000-8000-000000000010";

  const baseClaims = (): EraJwtPayload => ({
    sub: userId,
    email: "staff@example.com",
    organizationId: null,
    role: null,
    roles: [],
    isOwner: false,
    permissions: [],
    sessionVersion: 0,
  });

  function buildService() {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: userId,
          email: "staff@example.com",
          sessionVersion: 0,
          isSuperAdmin: false,
        }),
      },
      organizationMembership: {
        findUnique: jest.fn(),
      },
    };
    const jwt = new JwtService({});
    const config = {
      get: (key: string) => {
        if (key === "ERA_JWT_REFRESH_SECRET") return "orch-refresh-secret-test";
        if (key === "ERA_JWT_SECRET") return "orch-access-secret-test";
        if (key === "ERA_JWT_ISSUER") return "era-orchestrator";
        if (key === "ERA_JWT_AUDIENCE_FINANCE") return "era-finance-core";
        return undefined;
      },
    };
    return new AuthService(
      prisma as never,
      {} as never,
      jwt as never,
      config as never,
      {} as never,
      {} as never,
    );
  }

  beforeEach(() => {
    clearStaffSessionRevocationsForTests();
  });

  it("logout then refresh replay returns 401", async () => {
    const svc = buildService();
    const sid = randomUUID();
    const refreshToken = await svc.issueRefreshToken(userId, null, sid);
    await svc.logoutStaffSession({ refreshToken });
    await expect(svc.refresh(refreshToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("logout then access verify returns 401", async () => {
    const svc = buildService();
    const sid = randomUUID();
    const accessToken = await svc.issueAccessToken(baseClaims(), sid);
    const refreshToken = await svc.issueRefreshToken(userId, null, sid);
    await svc.logoutStaffSession({ accessToken, refreshToken });
    await expect(svc.verifyAccessToken(accessToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("logout revokes only the presented session", async () => {
    const svc = buildService();
    const sidA = randomUUID();
    const sidB = randomUUID();
    const accessA = await svc.issueAccessToken(baseClaims(), sidA);
    const refreshA = await svc.issueRefreshToken(userId, null, sidA);
    const accessB = await svc.issueAccessToken(baseClaims(), sidB);
    const refreshB = await svc.issueRefreshToken(userId, null, sidB);

    await svc.logoutStaffSession({ accessToken: accessA, refreshToken: refreshA });

    await expect(svc.verifyAccessToken(accessA)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(svc.refresh(refreshA)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(svc.verifyAccessToken(accessB)).resolves.toMatchObject({
      sub: userId,
    });
    await expect(svc.refresh(refreshB)).resolves.toMatchObject({
      accessToken: expect.any(String),
    });
  });

  it("POST auth/logout reads access and refresh from Cookie header", async () => {
    const svc = buildService();
    const sid = randomUUID();
    const accessToken = await svc.issueAccessToken(baseClaims(), sid);
    const refreshToken = await svc.issueRefreshToken(userId, null, sid);
    const ctl = new AuthController(svc);
    await ctl.logout({
      headers: {
        cookie: `${ORCH_STAFF_ACCESS_COOKIE}=${accessToken}; ${ORCH_STAFF_REFRESH_COOKIE}=${refreshToken}`,
      },
    } as never);
    await expect(svc.verifyAccessToken(accessToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("refresh fails closed when revocation store is unavailable", async () => {
    const svc = buildService();
    const sid = randomUUID();
    const refreshToken = await svc.issueRefreshToken(userId, null, sid);
    __setStaffSessionRevocationRedisUnavailableForTests(true);
    await expect(svc.refresh(refreshToken)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});