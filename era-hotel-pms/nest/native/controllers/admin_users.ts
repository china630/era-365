import { Controller, Get, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createUser, listUsers } from '@/lib/services/user.service';

const createSchema = z.object({
  login: z.string().min(2),
  fullName: z.string().min(1),
  password: z.string().min(6),
  roleId: z.string().uuid(),
  email: z.string().email().optional(),
  department: z.string().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminUsersController {
  @Get("api/admin/users")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.USERS_MANAGE);
    const users = await listUsers();
    return serialize(
        users.map((u) => ({
          id: u.id,
          login: u.login,
          fullName: u.fullName,
          email: u.email,
          department: u.department,
          status: u.status,
          isCrossSystem: u.isCrossSystem,
          cpEmploymentId: u.cpEmploymentId,
          positionTitle: u.positionTitle,
          role: u.role.code,
          roleName: u.role.name,
          lastLoginAt: u.lastLoginAt,
        })),
      );
  
    });
    }

  @Post("api/admin/users")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  try {
    assertPermission(session, PERMISSIONS.USERS_MANAGE);
    const body = createSchema.parse(httpReq.body);
    const user = await createUser(body);
    return serialize(user);
  } catch (err) {
    if (err instanceof Error && (err as Error & { code?: string }).code === 'QUOTA_EXCEEDED') {
      throw new HttpException({ error: err.message }, 403);
    }
    if (err instanceof Error && err.message.includes('Forbidden')) {
      throw new HttpException({ error: err.message }, 403);
    }
    throw err;
  }

    });
    }
}
