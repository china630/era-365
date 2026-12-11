import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from "zod";
import { isPlatformSuperAdminUser } from "@/lib/auth/platform-super-admin";
import { recordHotelAudit } from "@/lib/satellite-audit";
import { countOpsWipe, runOpsWipe } from "@/lib/services/ops-wipe.service";
import { nestHeader } from "../../bridge";

const confirmSchema = z.object({
  organizationId: z.string().uuid(),
  confirmPhrase: z.literal("WIPE"),
  ops: z.array(z.string()).optional(),
});

async function superAdminSession(session: SatelliteStaffSessionPayload) {
  if (!isPlatformSuperAdminUser({ email: session.email ?? null, login: session.login })) {
    throw Object.assign(new Error("Forbidden: platform super admin only"), { status: 403 });
  }
  return session;
}

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminOpsWipeController {
  @Get("api/admin/ops-wipe")
  @HttpCode(200)
  get_0(@Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      const authed = await superAdminSession(session);
      return {
        organizationId: authed.organizationId,
        counts: await countOpsWipe(authed.organizationId),
      };
    });
  }

  @Post("api/admin/ops-wipe")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      const authed = await superAdminSession(session);
      const body = confirmSchema.parse(httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
      if (body.organizationId !== authed.organizationId) {
        throw Object.assign(new Error("Organization changed since counts were loaded — reload the page"), {
          status: 409,
        });
      }
      const deleted = await runOpsWipe(authed.organizationId, body.ops ? { ops: body.ops } : undefined);
      await recordHotelAudit(
        { userId: authed.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
        "OpsWipe",
        authed.organizationId,
        "WIPE",
        { deleted },
      );
      return {
        organizationId: authed.organizationId,
        deleted,
        counts: await countOpsWipe(authed.organizationId),
      };
    });
  }
}
