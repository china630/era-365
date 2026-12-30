import {
  consumeSsoSignatureOnce,
  executeSatelliteSsoExchange,
  finishUnifiedStaffLoginCookies,
  orchestratorStaffAuthClientFromEnv,
  resolveOrchestratorStaffUserIdByEmail,
  resolveVerifiedSsoFinanceRole,
  runInSatelliteTenant,
  ssoExchangeBodySchema,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-crm-roles";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { grantsForUser } from "@/lib/auth/crm-permission.service";
import { ensureCrmTenant } from "@/lib/ensure-crm-tenant";
import { nestHeader, sendJson, sendRouteError, withCrmPublicHttp } from "../bridge";

/**
 * SEC-SSO-02 + SEC-SSO-01: HMAC role bind + one-time signature consume.
 * System role packages are seeded before the kit binds the CP role.
 */

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.post("/api/auth/sso/exchange", async (httpReq, httpRes) => {
    try {
      await withCrmPublicHttp(httpReq, async () => {
        const body = ssoExchangeBodySchema.parse(httpReq.body);
        if (body.expiresAt < Math.floor(Date.now() / 1000)) {
          sendJson(httpRes, { error: "SSO token expired" }, 401);
          return;
        }
        const financeRole = resolveVerifiedSsoFinanceRole({
          email: body.email,
          organizationId: body.organizationId,
          expiresAt: body.expiresAt,
          signature: body.signature,
          financeRole: body.financeRole,
          jti: body.jti,
        });
        if (!financeRole) {
          sendJson(httpRes, { error: "Invalid SSO signature" }, 401);
          return;
        }
        if (!consumeSsoSignatureOnce(body.signature, body.expiresAt)) {
          sendJson(httpRes, { error: "SSO ticket already used" }, 401);
          return;
        }

        await runInSatelliteTenant(body.organizationId, async () => {
          await ensureCrmTenant(body.organizationId);
          await ensureSystemRoles(prisma, body.organizationId);

          const { user } = await executeSatelliteSsoExchange({ ...body, financeRole }, prisma);

          const dbUser = await prisma.user.findFirst({
            where: { id: user.id, organizationId: body.organizationId },
            include: { role: true },
          });
          if (!dbUser) {
            sendJson(httpRes, { error: "SSO user missing" }, 500);
            return;
          }

          const isOwner = user.isOwner === true || dbUser.role.code === OWNER_ROLE_CODE;
          const permissions = grantsForUser({
            login: dbUser.login,
            email: body.email,
            role: dbUser.role,
            isOwner,
          });
          const orchStaff = await resolveOrchestratorStaffUserIdByEmail(
            orchestratorStaffAuthClientFromEnv(),
            body.email,
          );
          const localRow = await prisma.user.findUnique({ where: { id: dbUser.id } });
          if (localRow?.controlPlaneUserId && localRow.controlPlaneUserId !== orchStaff.userId) {
            sendJson(httpRes, { error: "Invalid SSO signature" }, 401);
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
            res: httpRes,
            service: SAT_STAFF_SERVICE,
            orchestratorUserId: orchStaff.userId,
            sessionVersion: orchStaff.sessionVersion,
            session: {
              login: user.login,
              email: body.email,
              role: dbUser.role.code,
              roles: user.roles,
              fullName: user.fullName,
              organizationId: body.organizationId,
              isOwner,
              financeRole: user.financeRole,
              permissions,
            },
            jsonBody: {
              user: { ...user, id: orchStaff.userId, permissions },
            },
          });
          sendJson(httpRes, publicBody, 200);
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}
