import { handleSatelliteStaffRefreshRequest , prismaStaffUserSubOrControlPlane } from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { prisma } from "@/lib/prisma";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { grantsForUser } from "@/lib/auth/wholesale-permission.service";
import { nestHeader, runWithNestHttp, runWithStaffTenantIfPresent, sendJson, sendRouteError } from "../bridge";

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.post("/api/auth/refresh", async (httpReq, httpRes) => {
    try {
      await runWithNestHttp(httpReq, async () => {
        await runWithStaffTenantIfPresent(httpReq, async () => {
          const out = await handleSatelliteStaffRefreshRequest({
            req: httpReq,
            res: httpRes,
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
              return {
                id: row.id,
                sessionVersion: row.sessionVersion,
                active: true,
                sessionPayload: {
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
            sendJson(httpRes, out.body, out.status);
            return;
          }
          sendJson(httpRes, out.body, 200);
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}