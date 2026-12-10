import { Controller, Delete, HttpCode, HttpException, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from "zod";
import { publishSatelliteRole } from "@era/satellite-kit";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { canDeleteHotelRole, canMutateCustomRoleMeta } from "@/lib/auth/hotel-role-admin";
import { findHotelRoleByCodeWithUserCount, updateHotelRoleName, deleteHotelRole } from "@/lib/services/hotel-role.service";
import { recordHotelAudit } from "@/lib/satellite-audit";

type RouteParams = { params: Promise<{ code: string }> };

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminRolesCodeController {
  @Patch("api/admin/roles/:code")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.ACCESS_MANAGE);

    const { code } = httpReq.params;
    const organizationId = session.organizationId;
    const body = patchSchema.parse(httpReq.body);

    const role = await findHotelRoleByCodeWithUserCount(organizationId, code);
    if (!role) throw new HttpException({ error: "Role not found" }, 404);

    if (!canMutateCustomRoleMeta(role)) {
      throw new HttpException({ error: "Cannot rename a system role" }, 400);
    }

    const before = { name: role.name };
    const updated = await updateHotelRoleName(role.id, body.name);

    await recordHotelAudit(
      { userId: session!.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
      "Role",
      role.id,
      "ROLE_UPDATE",
      { code: role.code, before, after: { name: updated.name } },
    );

    void publishSatelliteRole({
      organizationId,
      satelliteKey: "industry_hotel_pms",
      code: updated.code,
      name: updated.name,
      active: true,
    });

    return {
      code: updated.code,
      name: updated.name,
      isSystem: updated.isSystem,
      cloneFromCode: updated.cloneFromCode,
    };
  
    });
    }

  @Delete("api/admin/roles/:code")
  @HttpCode(200)
  delete_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.ACCESS_MANAGE);

    const { code } = httpReq.params;
    const organizationId = session.organizationId;
    const role = await findHotelRoleByCodeWithUserCount(organizationId, code);
    if (!role) throw new HttpException({ error: "Role not found" }, 404);
    const deletable = canDeleteHotelRole({
      isSystem: role.isSystem,
      code: role.code,
      userCount: role._count.users,
    });
    if (!deletable.ok) {
      if (deletable.reason === "system") {
        throw new HttpException({ error: "Cannot delete a system role" }, 400);
      }
      throw new HttpException({ error: "Role still has users", userCount: role._count.users }, 409);
    }

    await deleteHotelRole(role.id);
    await recordHotelAudit(
      { userId: session!.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
      "Role",
      role.id,
      "ROLE_DELETE",
      { code: role.code, name: role.name },
    );

    void publishSatelliteRole({
      organizationId,
      satelliteKey: "industry_hotel_pms",
      code: role.code,
      name: role.name,
      active: false,
    });

    return { deleted: true, code: role.code };
  
    });
    }
}
