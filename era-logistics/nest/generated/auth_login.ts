import {
  authenticateUnifiedIndustryStaffLogin,
  finishUnifiedStaffLoginCookies,
  jsonLoginHostBinding,
  satelliteRuntimeConfig,
  staffLoginFailureJsonBody,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-logistics-roles";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { grantsForUser } from "@/lib/auth/logistics-permission.service";
import { findUserWithRoleById } from "@/lib/logistics-auth.service";
import { nestHeader, runWithNestHttp, runWithStaffTenantIfPresent, sendJson, sendRouteError, sendWebResponse } from "../bridge";

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.post("/api/auth/login", async (httpReq, httpRes) => {
    try {
      const web = await runWithNestHttp(httpReq, async () => {
        return runWithStaffTenantIfPresent(httpReq, async () => {
          const auth = await authenticateUnifiedIndustryStaffLogin({
            headers: { get: (name: string) => nestHeader(httpReq, name) },
            body: httpReq.body,
            prisma,
            isShared: satelliteRuntimeConfig().deploymentTopology === "SHARED",
            satelliteKey: SAT_STAFF_SERVICE,
          });
          if (!auth.ok) {
            return sendJson(httpRes, staffLoginFailureJsonBody(auth), auth.status);
          }
          const organizationId = auth.organizationId;
          await ensureSystemRoles(prisma, organizationId);

          const user = await findUserWithRoleById(auth.user.id);
          if (!user) return sendJson(httpRes, { error: "Invalid credentials" }, 401);
          const isOwner = user.role.code === OWNER_ROLE_CODE;
          const permissions = grantsForUser({
            login: user.login,
            email: user.email,
            role: user.role,
            isOwner,
          });

          const publicBody = await finishUnifiedStaffLoginCookies({
            headers: { get: (name: string) => nestHeader(httpReq, name) },
            loginBody: httpReq.body,
            res: httpRes,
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