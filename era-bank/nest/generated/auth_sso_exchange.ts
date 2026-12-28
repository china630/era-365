import {
  consumeSsoSignatureOnce,
  enterSatelliteTenant,
  finishUnifiedStaffLoginCookies,
  mapFinanceRoleToSatellite,
  orchestratorStaffAuthClientFromEnv,
  resolveOrchestratorStaffUserIdByEmail,
  resolveVerifiedSsoFinanceRole,
  SATELLITE_ROLE,
  ssoExchangeBodySchema,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { jsonOk } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { provisionSsoOpsUser } from "@/lib/bank-ops.service";
import { ensureSystemBankRoles, BANK_PERMISSION_CATALOG_VERSION } from "@/lib/auth/ensure-system-bank-roles";
import { ALL_PERMISSIONS, effectiveRolePermissions, permissionsForRole, serializePermissions, SYSTEM_ROLE_NAMES, type RoleCode } from "@/lib/auth/permissions";
import { hasBankPermissionBypass } from "@/lib/auth/permission-check";
import { enterBankStaff, bankNestSession, nestHeader, nestQuery, readNestForm, rejectMissingAgency, runWithBankTenant, runWithNestHttp, runWithStaffTenantIfPresent, sendBytes, sendJson, sendRouteError, sendWebResponse } from "../bridge";

/** Default HQ branch label for owner SSO (org-scoped via OpsUser.organizationId). */
const DEFAULT_HQ_BRANCH_ID = "hq";

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.post("/api/auth/sso/exchange", async (httpReq, httpRes) => {
    try {
      const web = await runWithNestHttp(httpReq, async () => {
        return runWithStaffTenantIfPresent(httpReq, async () => {
      const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const request = {
        url: requestUrl.toString(),
        method: httpReq.method,
        nextUrl: requestUrl,
        headers: { get: (name: string) => nestHeader(httpReq, name) },
        json: async () => httpReq.body,
        text: async () => (typeof httpReq.body === "string" ? httpReq.body : JSON.stringify(httpReq.body ?? "")),
      };

  
    const body = ssoExchangeBodySchema.parse(httpReq.body);
    if (body.expiresAt < Math.floor(Date.now() / 1000)) {
      return sendJson(httpRes, { error: "SSO token expired" }, 401);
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
      return sendJson(httpRes, { error: "Invalid SSO signature" }, 401);
    }
    if (!consumeSsoSignatureOnce(body.signature, body.expiresAt)) {
      return sendJson(httpRes, { error: "SSO ticket already used" }, 401);
    }

    enterSatelliteTenant({ organizationId: body.organizationId });
    await ensureSystemBankRoles(prisma, body.organizationId);

    const satelliteRole = mapFinanceRoleToSatellite(financeRole) as RoleCode;
    const roleName =
      SYSTEM_ROLE_NAMES[satelliteRole] ??
      (satelliteRole === SATELLITE_ROLE.BUSINESS_OWNER
        ? "Business Owner"
        : "Executive viewer");

    const username = `sso_${body.email.split("@")[0]}`;
    const isOwner = satelliteRole === SATELLITE_ROLE.BUSINESS_OWNER;
    const user = await provisionSsoOpsUser({
      organizationId: body.organizationId,
      satelliteRole,
      roleName,
      permissionsJson: serializePermissions(permissionsForRole(satelliteRole)),
      permissionCatalogVersion: BANK_PERMISSION_CATALOG_VERSION,
      username,
      fullName: body.fullName,
      branchId: DEFAULT_HQ_BRANCH_ID,
    });

    const bypass = hasBankPermissionBypass({
      login: user.username,
      email: body.email,
      role: user.opsRole.code,
      isOwner,
    });
    const permissions = bypass
      ? [...ALL_PERMISSIONS]
      : effectiveRolePermissions(
          user.opsRole.code,
          user.opsRole.permissionsJson,
        );

    const orchStaff = await resolveOrchestratorStaffUserIdByEmail(
      orchestratorStaffAuthClientFromEnv(),
      body.email,
    );
    const localRow = await prisma.opsUser.findUnique({ where: { id: user.id } });
    if (
      localRow?.controlPlaneUserId &&
      localRow.controlPlaneUserId !== orchStaff.userId
    ) {
      return sendJson(httpRes, { error: "Invalid SSO signature" }, 401);
    }
    if (localRow && !localRow.controlPlaneUserId) {
      await prisma.opsUser.update({
        where: { id: localRow.id },
        data: {
          controlPlaneUserId: orchStaff.userId,
          sessionVersion: orchStaff.sessionVersion,
        },
      });
    }

    const res = jsonOk({
      user: {
        id: orchStaff.userId,
        login: user.username,
        fullName: user.fullName,
        role: user.opsRole.code,
        organizationId: body.organizationId,
        permissions,
      },
    });
    const publicBody = await finishUnifiedStaffLoginCookies({
      res: httpRes,
      service: SAT_STAFF_SERVICE,
      orchestratorUserId: orchStaff.userId,
      sessionVersion: orchStaff.sessionVersion,
      session: {
        login: user.username,
        email: body.email,
        role: user.opsRole.code,
        fullName: user.fullName,
        organizationId: body.organizationId,
        isOwner,
        permissions,
        financeRole,
      },
      jsonBody: res.body as Record<string, unknown>,
    });
    return sendJson(httpRes, publicBody, res.status);
  
        });
      });
      if (web instanceof Response) await sendWebResponse(httpRes, web);
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}
