import { Controller, Get, HttpCode, HttpException, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { z } from "zod";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS, ROLE_PERMISSIONS, effectiveRolePermissions, isHotelPermission, parsePermissions, serializePermissions, type Permission, type RoleCode } from "@/lib/auth/permissions";
import { isSystemHotelRoleCode } from "@/lib/hotel-roles";
import { findHotelRoleByCode, updateHotelRolePermissions } from "@/lib/services/hotel-role.service";
import { recordHotelAudit } from "@/lib/satellite-audit";

const patchSchema = z.object({
  permissions: z.array(z.string()).optional(),
  resetToDefaults: z.boolean().optional(),
});

type RouteParams = { params: Promise<{ code: string }> };


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminRolesCodePermissionsController {
  @Get("api/admin/roles/:code/permissions")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.ACCESS_MANAGE);

    const { code } = httpReq.params;
    const organizationId = session.organizationId;
    const role = await findHotelRoleByCode(organizationId, code);
    if (!role) throw new HttpException({ error: "Role not found" }, 404);

    const permissions = effectiveRolePermissions(role.code, role.permissionsJson);
    return {
      code: role.code,
      name: role.name,
      isSystem: role.isSystem,
      cloneFromCode: role.cloneFromCode,
      permissions,
      customized: parsePermissions(role.permissionsJson).length > 0,
    };
  
    });
    }

  @Patch("api/admin/roles/:code/permissions")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.ACCESS_MANAGE);

    const { code } = httpReq.params;
    const organizationId = session.organizationId;
    const body = patchSchema.parse(httpReq.body);
    const role = await findHotelRoleByCode(organizationId, code);
    if (!role) throw new HttpException({ error: "Role not found" }, 404);

    let next: Permission[];
    if (body.resetToDefaults) {
      if (isSystemHotelRoleCode(code) && ROLE_PERMISSIONS[code as RoleCode]) {
        next = [...ROLE_PERMISSIONS[code as RoleCode]];
      } else if (role.cloneFromCode) {
        const donor = await findHotelRoleByCode(organizationId, role.cloneFromCode);
        if (!donor) {
          throw new HttpException({ error: "cloneFrom role missing; cannot reset" }, 400);
        }
        next = effectiveRolePermissions(donor.code, donor.permissionsJson);
      } else {
        throw new HttpException({ error: "No defaults available for this role" }, 400);
      }
    } else if (body.permissions) {
      const invalid = body.permissions.filter((p) => !isHotelPermission(p));
      if (invalid.length > 0) {
        throw new HttpException({ error: "Unknown permission codes", invalid }, 400);
      }
      next = body.permissions as Permission[];
    } else {
      throw new HttpException({ error: "permissions or resetToDefaults required" }, 400);
    }

    const before = parsePermissions(role.permissionsJson);
    const updated = await updateHotelRolePermissions(
      role.id,
      serializePermissions(next),
    );

    await recordHotelAudit(
      { userId: session!.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
      "Role",
      role.id,
      "PERMISSIONS_UPDATE",
      {
        roleCode: code,
        before,
        after: next,
        resetToDefaults: body.resetToDefaults === true,
      },
    );

    return {
      code: updated.code,
      permissions: next,
      customized: true,
    };
  
    });
    }
}
