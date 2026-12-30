import { Controller, HttpException, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { getUserPermissions } from '@/lib/services/user.service';
import { isPlatformSuperAdminUser } from '@/lib/auth/platform-super-admin';
import { canRunHotelImport } from '@/lib/import/auth';
import { fetchControlPlaneOrganizationName, getRuntimeConfigMemory } from '@era/satellite-kit';
import { ALL_PERMISSIONS } from '@/lib/auth/permissions';
import { hasHotelPermissionBypass } from '@/lib/auth/permission-check';
import { ensureHotelRolesForOrganization, loadHotelProfileSummary, loadUserWithRole } from '@/lib/services/hotel-auth.service';
import { getHotelPolicy } from '@/lib/services/hotel-policy.service';


@Controller()
@UseGuards(HotelStaffGuard)
export class AuthMeController {
  @Get("api/auth/me")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    if (!session) throw new HttpException({ error: 'Unauthorized' }, 401);

    const organizationId = session.organizationId;
    // Wave 2: remap leftover legacy keys for active sessions (idempotent at v2).
    await ensureHotelRolesForOrganization(organizationId);

    const user = await loadUserWithRole(session.sub, organizationId);
    if (!user) throw new HttpException({ error: 'Unauthorized' }, 401);

    const profile = await loadHotelProfileSummary();

    // Company name is owned by the orchestrator (control plane). Prefer it and
    // fall back to the local hotel profile name if the control plane is unreachable.
    const controlPlaneName = profile?.organizationId
      ? await fetchControlPlaneOrganizationName(profile.organizationId)
      : null;

    const bypass = hasHotelPermissionBypass({
      login: user.login,
      email: user.email ?? undefined,
      role: user.role.code,
      isOwner: session.isOwner,
    });
    const permissions = bypass
      ? [...ALL_PERMISSIONS]
      : await getUserPermissions(user);

    const guestModules = await getHotelPolicy();

    const canRunElektrawebImport = await canRunHotelImport({
      organizationId,
      email: user.email,
      login: user.login,
      roleCode: user.role.code,
      permissions,
      isOwner: session.isOwner === true || user.role.code === 'BUSINESS_OWNER',
    });

    const canonicalUserId = user.controlPlaneUserId ?? user.id;
    return {
      id: canonicalUserId,
      login: user.login,
      fullName: user.fullName,
      role: user.role.code,
      department: user.department,
      permissions,
      organizationName: controlPlaneName ?? profile?.name ?? null,
      organizationId: profile?.organizationId ?? null,
      isPlatformSuperAdmin: isPlatformSuperAdminUser(user),
      isOwner: session.isOwner === true || user.role.code === 'BUSINESS_OWNER',
      canRunElektrawebImport,
      onlineCheckInEnabled: guestModules.onlineCheckInEnabled,
      clinicCapacityAlarmEnabled: guestModules.clinicCapacityAlarmEnabled,
      hotelWebsiteBuilderEnabled: guestModules.hotelWebsiteBuilderEnabled,
      activeModules: getRuntimeConfigMemory().activeModules ?? [],
    };
    });
  }
}
