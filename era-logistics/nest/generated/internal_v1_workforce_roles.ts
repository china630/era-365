import { listWorkforceRoleCodes } from "@/lib/logistics-role.service";
import { runInSatelliteTenant } from "@era/satellite-kit";
import { nestHeader, sendJson, sendRouteError, withLogisticsPublicHttp } from "../bridge";

function bridgeSecret(): string {
  return process.env.SATELLITE_BRIDGE_SECRET?.trim() || "";
}

/** Control plane reads role codes. Permissions stay on this satellite. */

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.get("/api/internal/v1/workforce/roles", async (httpReq, httpRes) => {
    try {
      await withLogisticsPublicHttp(httpReq, async () => {
        const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
        const secret = bridgeSecret();
        const header = nestHeader(httpReq, "x-satellite-bridge-secret")?.trim() ?? "";
        if (!secret || header !== secret) {
          sendJson(httpRes, { error: "Unauthorized" }, 401);
          return;
        }
        const organizationId = requestUrl.searchParams.get("organizationId")?.trim() ?? "";
        if (!organizationId) {
          sendJson(httpRes, { error: "organizationId required" }, 400);
          return;
        }
        await runInSatelliteTenant(organizationId, async () => {
          const roles = await listWorkforceRoleCodes(organizationId);
          sendJson(httpRes, {
            roles: roles.map((role) => ({
              code: role.code,
              name: role.name,
              active: true,
            })),
          });
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}