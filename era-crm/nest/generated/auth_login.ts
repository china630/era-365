import {
  authenticateUnifiedIndustryStaffLogin,
  finishUnifiedStaffLoginCookies,
  jsonLoginHostBinding,
  satelliteRuntimeConfig,
  staffLoginFailureJsonBody,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { jsonOk } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-crm-roles";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { grantsForUser } from "@/lib/auth/crm-permission.service";
import { findUserWithRoleById } from "@/lib/users.service";
import { enterCrmStaff, crmNestSession, nestHeader, nestQuery, readNestForm, rejectMissingAgency, runWithCrmTenant, runWithNestHttp, runWithStaffTenantIfPresent, sendBytes, sendJson, sendRouteError, sendWebResponse } from "../bridge";



export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.post("/api/auth/login", async (httpReq, httpRes) => {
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

  
    const auth = await authenticateUnifiedIndustryStaffLogin({
      request,
      prisma,
      isShared: satelliteRuntimeConfig().deploymentTopology === "SHARED",
      satelliteKey: SAT_STAFF_SERVICE,
    });
    if (!auth.ok) {
      return sendJson(httpRes, staffLoginFailureJsonBody(auth), auth.status);
    }
    const found = auth.user;
    const organizationId = auth.organizationId;
    await ensureSystemRoles(prisma, organizationId);

    const user = await findUserWithRoleById(found.id);
    // Hotel parity: refuse DISABLED (and any non-ACTIVE) after role refresh.
    if (!user || user.status !== "ACTIVE") {
      return sendJson(httpRes, { error: "Invalid credentials" }, 401);
    }
    const isOwner = user.role.code === OWNER_ROLE_CODE;
    const permissions = grantsForUser({
      login: user.login,
      email: user.email,
      role: user.role,
      isOwner,
    });

    const res = jsonOk({
      user: {
        id: auth.orchestratorUserId,
        login: user.login,
        fullName: user.fullName,
        role: user.role.code,
        organizationId,
        permissions,
      },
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
        text: async () => (typeof httpReq.body === "string" ? httpReq.body : JSON.stringify(httpReq.body ?? "")),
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
