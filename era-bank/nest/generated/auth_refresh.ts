import { handleSatelliteStaffRefreshRequest , prismaStaffUserSubOrControlPlane } from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { prisma } from "@/lib/prisma";
import { ALL_PERMISSIONS, effectiveRolePermissions } from "@/lib/auth/permissions";
import { hasBankPermissionBypass } from "@/lib/auth/permission-check";
import { runWithNestHttp, runWithStaffTenantIfPresent, sendJson, sendRouteError } from "../bridge";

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
              const row = await prisma.opsUser.findFirst({
                where: {
                  organizationId,
                  ...prismaStaffUserSubOrControlPlane(sub),
                },
                include: { opsRole: true },
              });
              if (!row || row.status !== "ACTIVE") return null;
              const isOwner = row.opsRole.code === "BUSINESS_OWNER";
              const bypass = hasBankPermissionBypass({
                login: row.username,
                role: row.opsRole.code,
                isOwner,
              });
              const permissions = bypass
                ? [...ALL_PERMISSIONS]
                : effectiveRolePermissions(
                    row.opsRole.code,
                    row.opsRole.permissionsJson,
                  );
              return {
                id: row.id,
                sessionVersion: row.sessionVersion,
                active: true,
                sessionPayload: {
                  login: row.username,
                  role: row.opsRole.code,
                  fullName: row.fullName,
                  organizationId,
                  permissions,
                  isOwner,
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