import {
  authenticateUnifiedIndustryStaffLogin,
  finishUnifiedStaffLoginCookies,
  jsonLoginHostBinding,
  satelliteRuntimeConfig,
  staffLoginFailureJsonBody,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { bankUnifiedStaffPrisma } from "@/lib/auth/bank-unified-staff-prisma";
import { prisma } from "@/lib/prisma";
import { ensureSystemBankRoles } from "@/lib/auth/ensure-system-bank-roles";
import { createOpsSession, findOpsRoleById, findOpsUserForLogin } from "@/lib/bank-ops.service";
import { ALL_PERMISSIONS, effectiveRolePermissions } from "@/lib/auth/permissions";
import { hasBankPermissionBypass } from "@/lib/auth/permission-check";
import { nestHeader, runWithNestHttp, runWithStaffTenantIfPresent, sendJson, sendRouteError, sendWebResponse } from "../bridge";

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.post("/api/auth/login", async (httpReq, httpRes) => {
    try {
      const web = await runWithNestHttp(httpReq, async () => {
        return runWithStaffTenantIfPresent(httpReq, async () => {
          const auth = await authenticateUnifiedIndustryStaffLogin({
            headers: { get: (name: string) => nestHeader(httpReq, name) },
            body: httpReq.body,
            prisma: bankUnifiedStaffPrisma,
            isShared: satelliteRuntimeConfig().deploymentTopology === "SHARED",
            satelliteKey: SAT_STAFF_SERVICE,
          });
          if (!auth.ok) {
            return sendJson(httpRes, staffLoginFailureJsonBody(auth), auth.status);
          }

          const opsUser = await findOpsUserForLogin(auth.organizationId, auth.user.login);
          if (!opsUser || opsUser.status !== "ACTIVE") {
            return sendJson(httpRes, { error: "Invalid credentials" }, 401);
          }

          await ensureSystemBankRoles(prisma, opsUser.organizationId);
          const role = await findOpsRoleById(opsUser.opsRoleId);

          const bypass = hasBankPermissionBypass({
            login: opsUser.username,
            role: role.code,
            isOwner: role.code === "BUSINESS_OWNER",
          });
          const permissions = bypass
            ? [...ALL_PERMISSIONS]
            : effectiveRolePermissions(role.code, role.permissionsJson);

          await createOpsSession({ opsUserId: opsUser.id, branchId: opsUser.branchId });

          const publicBody = await finishUnifiedStaffLoginCookies({
            headers: { get: (name: string) => nestHeader(httpReq, name) },
            loginBody: httpReq.body,
            res: httpRes,
            service: SAT_STAFF_SERVICE,
            orchestratorUserId: auth.orchestratorUserId,
            sessionVersion: auth.sessionVersion,
            session: {
              login: opsUser.username,
              role: role.code,
              fullName: opsUser.fullName,
              organizationId: opsUser.organizationId,
              permissions,
              isOwner: role.code === "BUSINESS_OWNER",
            },
            jsonBody: {
              user: {
                id: auth.orchestratorUserId,
                login: opsUser.username,
                fullName: opsUser.fullName,
                role: role.code,
                branchId: opsUser.branchId,
                organizationId: opsUser.organizationId,
                permissions,
              },
            },
          });
          return sendJson(httpRes, publicBody, 200);
        });
      });
      if (web instanceof Response) await sendWebResponse(httpRes, web);
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
  http.get("/api/auth/login", async (httpReq, httpRes) => {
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
            text: async () =>
              typeof httpReq.body === "string" ? httpReq.body : JSON.stringify(httpReq.body ?? ""),
          };
          return sendWebResponse(httpRes, jsonLoginHostBinding(request));
        });
      });
      if (web instanceof Response) await sendWebResponse(httpRes, web);
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}