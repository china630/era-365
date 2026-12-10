import { Controller, HttpCode, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { updateUser } from '@/lib/services/user.service';

const patchSchema = z.object({
  fullName: z.string().min(1).optional(),
  password: z.string().min(6).optional(),
  roleId: z.string().uuid().optional(),
  email: z.string().email().nullable().optional(),
  department: z.string().nullable().optional(),
  status: z.enum(['ACTIVE', 'DISABLED']).optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminUsersIdController {
  @Patch("api/admin/users/:id")
  @HttpCode(200)
  patch_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.USERS_MANAGE);
    const { id } = httpReq.params;
    const body = patchSchema.parse(httpReq.body);
    const user = await updateUser(id, body);
    return serialize({
        id: user.id,
        login: user.login,
        fullName: user.fullName,
        email: user.email,
        department: user.department,
        status: user.status,
        role: user.role.code,
      });
  
    });
    }
}
