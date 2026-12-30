import {
  authenticateUnifiedIndustryStaffLogin,
  finishUnifiedStaffLoginCookies,
  jsonLoginHostBinding,
  runInSatelliteTenant,
  satelliteRuntimeConfig,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-auto-roles";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { grantsForUser } from "@/lib/auth/auto-permission.service";
import { findUserWithRoleById } from "@/lib/auth-user.service";
import { nestHeader, sendJson, sendRouteError, sendWebResponse, withAutoOptionalStaffHttp } from "../bridge";



export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.post("/api/auth/login", async (httpReq, httpRes) => {
    try {
      await withAutoOptionalStaffHttp(httpReq, async () => {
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

        const auth = await authenticateUnifiedIndustryStaffLogin({
          request,
          prisma,
          isShared: satelliteRuntimeConfig().deploymentTopology === "SHARED",
          satelliteKey: SAT_STAFF_SERVICE,
        });
        if (!auth.ok) {
          sendJson(httpRes, { error: auth.error }, auth.status);
          return;
        }
        await runInSatelliteTenant(auth.organizationId, async () => {
          const organizationId = auth.organizationId;
          await ensureSystemRoles(prisma, organizationId);

          const user = await findUserWithRoleById(auth.user.id);
          if (!user) {
            sendJson(httpRes, { error: "Invalid credentials" }, 401);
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
          sendJson(httpRes, publicBody, 200);
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
  http.get("/api/auth/login", async (httpReq, httpRes) => {
    try {
      await withAutoOptionalStaffHttp(httpReq, async () => {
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
        await sendWebResponse(httpRes, jsonLoginHostBinding(request));
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}