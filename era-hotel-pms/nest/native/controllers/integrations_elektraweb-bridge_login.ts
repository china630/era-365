import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { signBridgeToken } from "@/lib/integration/elektraweb-bridge/auth";
import { authenticateElektrawebBridgeStaff, loadActiveUserWithRole } from "@/lib/integration/elektraweb-bridge/login.service";
import { enterBridgeTenant, getElektrawebBridgePolicy, isElektrawebBridgeEnabled, isPolicyInboundEnabled, requirePolicyHotelId } from "@/lib/integration/elektraweb-bridge/config";
import { sessionMayUseBridge } from "@/lib/integration/elektraweb-bridge/grants";
import { effectiveRolePermissions } from "@/lib/auth/permissions";
/**
 * Extension login → bridge JWT bound to the chosen ERA hotel org + policy hotel id.
 */

@Controller()
export class IntegrationsElektrawebBridgeLoginController {
  @Post("api/integrations/elektraweb-bridge/login")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  
    if (!isElektrawebBridgeEnabled()) {
      throw new HttpException({ error: "Elektraweb bridge is disabled" }, 503);
    }

    const auth = await authenticateElektrawebBridgeStaff({ headers: { get: (name: string) => nestHeader(httpReq, name) }, body: (httpReq.body == null || httpReq.body === "" ? {} : httpReq.body) });
    if (!auth.ok) {
      throw new HttpException({ error: auth.error }, auth.status);
    }
    return runWithSatelliteTenant({ organizationId: auth.organizationId }, async () => {
      const user = await loadActiveUserWithRole(auth.user.id);
      if (!user || user.status !== "ACTIVE") {
        throw new HttpException({ error: "Invalid credentials" }, 401);
      }

      const role = user.role.code;
      const permissions = effectiveRolePermissions(role, user.role.permissionsJson);
      if (
        !sessionMayUseBridge({
          login: user.login,
          email: user.email ?? undefined,
          role,
          permissions,
          isOwner: role === "BUSINESS_OWNER",
        })
      ) {
        throw new HttpException(
          { error: "Forbidden: missing api:integration.elektraweb_bridge" },
          403,
        );
      }

      const organizationId = user.organizationId;
      const policy = await getElektrawebBridgePolicy(organizationId);
      if (!isPolicyInboundEnabled(policy) || !policy) {
        throw new HttpException(
          { error: "Elektraweb bridge inbound is off for this organization" },
          403,
        );
      }
      const elektrawebHotelId = requirePolicyHotelId(policy);
      enterBridgeTenant(organizationId);

      const token = await signBridgeToken({
        userId: user.id,
        login: user.login,
        role,
        fullName: user.fullName,
        organizationId,
        elektrawebHotelId,
      });

      return {
        token,
        organizationId,
        elektrawebHotelId,
        user: {
          login: user.login,
          fullName: user.fullName,
          role,
        },
        expiresInHours: 12,
      };
    });
    });
  }
}
