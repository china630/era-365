import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import {
  authenticateUnifiedIndustryStaffLogin,
  describeLoginHostBinding,
  executeSatelliteSsoExchange,
  expressKitHeaders,
  consumeSsoSignatureOnce,
  expressCookieReader,
  finishUnifiedStaffLoginCookies,
  handleSatelliteStaffLogoutRequest,
  handleSatelliteStaffRefreshRequest,
  orchestratorStaffAuthClientFromEnv,
  satelliteStaffAccessCookieName,
  resolveOrchestratorStaffUserIdByEmail,
  resolveVerifiedSsoFinanceRole,
  runInSatelliteTenant,
  satelliteRuntimeConfig,
  staffLoginFailureJsonBody,
  signSatelliteSession,
  staffLoginFailureJsonBody,
  ssoExchangeBodySchema,
  prismaStaffUserSubOrControlPlane,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-construction-roles";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { grantsForUser } from "@/lib/auth/construction-permission.service";
import { findUserProfileById, findUserWithRoleById } from "@/lib/auth-user.service";
import { isPlatformSuperAdminEdge } from "@/lib/auth/platform-super-admin-edge";
import type { StaffSession } from "@/lib/api-utils";
import {
  clearStaffAuthCookie,
  setStaffAuthCookie,
  withConstructionOptionalStaffHttp,
  withConstructionPublicHttp,
} from "../../bridge";
import { Staff } from "../decorators/staff-session.decorator";
import { ConstructionStaffGuard } from "../guards/staff.guard";
import { withStaffTenant } from "../tenant";
import { type ConstructionRequest } from "../session";

@Controller("api/auth")
export class AuthController {
  @Get("login")
  async loginHost(@Req() req: ConstructionRequest, @Res() res: Response) {
    await withConstructionPublicHttp(req, async () => {
      res.status(200).json(describeLoginHostBinding(expressKitHeaders(req)));
    });
  }

  @Post("login")
  async login(
    @Req() req: ConstructionRequest,
    @Res() res: Response,
    @Body() _body: unknown,
  ) {
    await withConstructionOptionalStaffHttp(req, async () => {
      const auth = await authenticateUnifiedIndustryStaffLogin({
        headers: expressKitHeaders(req),
        body: req.body,
        prisma,
        isShared: satelliteRuntimeConfig().deploymentTopology === "SHARED",
        satelliteKey: SAT_STAFF_SERVICE,
      });
      if (!auth.ok) {
        res.status(auth.status).json(staffLoginFailureJsonBody(auth));
        return;
      }
      await runInSatelliteTenant(auth.organizationId, async () => {
        const organizationId = auth.organizationId;
        await ensureSystemRoles(prisma, organizationId);
        const user = await findUserWithRoleById(auth.user.id);
        if (!user) {
          res.status(401).json({ error: "Invalid credentials" });
          return;
        }
        const isOwner = user.role.code === OWNER_ROLE_CODE;
        const permissions = grantsForUser({
          login: user.login,
          email: user.email,
          role: user.role,
          isOwner,
        });
        const publicBody = await finishUnifiedStaffLoginCookies({
          headers: expressKitHeaders(req),
          loginBody: req.body,
          res,
          service: SAT_STAFF_SERVICE,
          orchestratorUserId: auth.orchestratorUserId,
          sessionVersion: auth.sessionVersion,
          session: {
            login: user.login,
            email: user.email ?? undefined,
            role: user.role.code,
            fullName: user.fullName,
            organizationId,
            isOwner,
            permissions,
          },
          jsonBody: {
            user: {
              id: auth.orchestratorUserId,
              login: user.login,
              fullName: user.fullName,
              role: user.role.code,
              organizationId,
              permissions,
            },
          },
        });
        res.status(200).json(publicBody);
      });
    });
  }

  @Post("refresh")
  async refresh(@Req() req: ConstructionRequest, @Res() res: Response) {
    const out = await handleSatelliteStaffRefreshRequest({
      req,
      res,
      service: SAT_STAFF_SERVICE,
      loadUserForRefresh: async (sub, organizationId) => {
        if (!organizationId) return null;
        const row = await prisma.user.findFirst({
          where: {
            organizationId,
            ...prismaStaffUserSubOrControlPlane(sub),
          },
          include: { role: true },
        });
        if (!row || row.status !== "ACTIVE") return null;
        const isOwner = row.role.code === OWNER_ROLE_CODE;
        const permissions = grantsForUser({
          login: row.login,
          email: row.email,
          role: row.role,
          isOwner,
        });
        const sessionSub = row.controlPlaneUserId ?? row.id;
        return {
          id: row.id,
          sessionVersion: row.sessionVersion,
          active: true,
          sessionPayload: {
            sub: sessionSub,
            login: row.login,
            email: row.email ?? undefined,
            role: row.role.code,
            fullName: row.fullName,
            organizationId,
            isOwner,
            permissions,
          },
        };
      },
    });
    if (!out.ok) {
      res.status(out.status).json(out.body);
      return;
    }
    res.status(200).json(out.body);
  }

  @Post("logout")
  async logout(@Req() req: ConstructionRequest, @Res() res: Response) {
    await withConstructionOptionalStaffHttp(req, async () => {
      await handleSatelliteStaffLogoutRequest({
        res,
        service: SAT_STAFF_SERVICE,
        cookies: expressCookieReader(req),
        headers: expressKitHeaders(req),
        cookieName: satelliteStaffAccessCookieName(SAT_STAFF_SERVICE),
      });
      clearStaffAuthCookie(res);
      res.status(200).json({ ok: true });
    });
  }

  @Post("sso/exchange")
  async ssoExchange(
    @Req() req: ConstructionRequest,
    @Res() res: Response,
    @Body() body: unknown,
  ) {
    await withConstructionOptionalStaffHttp(req, async () => {
      const parsed = ssoExchangeBodySchema.parse(body);
      if (parsed.expiresAt < Math.floor(Date.now() / 1000)) {
        res.status(401).json({ error: "SSO token expired" });
        return;
      }
      const financeRole = resolveVerifiedSsoFinanceRole({
        email: parsed.email,
        organizationId: parsed.organizationId,
        expiresAt: parsed.expiresAt,
        signature: parsed.signature,
        financeRole: parsed.financeRole,
        jti: parsed.jti,
      });
      if (!financeRole) {
        res.status(401).json({ error: "Invalid SSO signature" });
        return;
      }
      if (!consumeSsoSignatureOnce(parsed.signature, parsed.expiresAt)) {
        res.status(401).json({ error: "SSO ticket already used" });
        return;
      }
      await runInSatelliteTenant(parsed.organizationId, async () => {
        await ensureSystemRoles(prisma, parsed.organizationId);
        const { user } = await executeSatelliteSsoExchange({ ...parsed, financeRole }, prisma);
        const dbUser = await findUserWithRoleById(user.id);
        if (!dbUser) {
          res.status(500).json({ error: "SSO user missing" });
          return;
        }
        const isOwner = user.isOwner === true || dbUser.role.code === OWNER_ROLE_CODE;
        const permissions = grantsForUser({
          login: dbUser.login,
          email: parsed.email,
          role: dbUser.role,
          isOwner,
        });
        const orchStaff = await resolveOrchestratorStaffUserIdByEmail(
          orchestratorStaffAuthClientFromEnv(),
          parsed.email,
        );
        const localRow = await prisma.user.findUnique({ where: { id: dbUser.id } });
        if (
          localRow?.controlPlaneUserId &&
          localRow.controlPlaneUserId !== orchStaff.userId
        ) {
          res.status(401).json({ error: "Invalid SSO signature" });
          return;
        }
        if (localRow && !localRow.controlPlaneUserId) {
          await prisma.user.update({
            where: { id: localRow.id },
            data: {
              controlPlaneUserId: orchStaff.userId,
              sessionVersion: orchStaff.sessionVersion,
            },
          });
        }

        const publicBody = await finishUnifiedStaffLoginCookies({
          headers: expressKitHeaders(req),
          loginBody: req.body,
          res,
          service: SAT_STAFF_SERVICE,
          orchestratorUserId: orchStaff.userId,
          sessionVersion: orchStaff.sessionVersion,
          session: {
            login: user.login,
            email: parsed.email,
            role: dbUser.role.code,
            roles: user.roles,
            fullName: user.fullName,
            organizationId: parsed.organizationId,
            isOwner,
            financeRole: user.financeRole,
            permissions,
          },
          jsonBody: {
            user: { ...user, id: orchStaff.userId, permissions },
          },
        });
        res.status(200).json(publicBody);
      });
    });
  }

  @Get("me")
  @UseGuards(ConstructionStaffGuard)
  me(@Req() req: ConstructionRequest, @Staff() session: StaffSession) {
    return withStaffTenant(req, session, async () => {
      const user = await findUserProfileById(session.sub, session.organizationId);
      if (!user) throw new NotFoundException({ error: "User not found" });
      return {
        id: user.id,
        login: user.login,
        email: user.email,
        fullName: user.fullName,
        role: session.role,
        organizationId: session.organizationId,
        organizationName: null,
        permissions: session.permissions,
        isOwner: session.isOwner === true || session.role === OWNER_ROLE_CODE,
        isPlatformSuperAdmin: isPlatformSuperAdminEdge(user),
      };
    });
  }

  @Post("session/refresh-permissions")
  @UseGuards(ConstructionStaffGuard)
  async refreshPermissions(
    @Req() req: ConstructionRequest,
    @Staff() session: StaffSession,
    @Res() res: Response,
  ) {
    await withStaffTenant(req, session, async () => {
      await ensureSystemRoles(prisma, session.organizationId);
      const token = await signSatelliteSession({
        sub: session.sub,
        sid: session.sid,
        login: session.login,
        email: session.email,
        role: session.role,
        roles: session.roles,
        fullName: session.fullName,
        organizationId: session.organizationId,
        isOwner: session.isOwner === true || session.role === OWNER_ROLE_CODE,
        financeRole: session.financeRole,
        permissions: session.permissions,
      });
      setStaffAuthCookie(res, token);
      res.status(200).json({ ok: true, permissions: session.permissions });
    });
  }
}