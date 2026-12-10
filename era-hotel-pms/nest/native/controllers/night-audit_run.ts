import { Controller, HttpException, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { nestHeader } from "../../bridge";
import { serialize } from '@/lib/serialize';
import { runNightAudit } from '@/lib/services/night-audit.service';
import { QaimeDayCloseBlockedError, QaimeDayCloseUnreachableError } from '@/lib/services/qaime-day-close-gate';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';


@Controller()
@UseGuards(HotelStaffGuard)
export class NightAuditRunController {
  @Post("api/night-audit/run")
  @HttpCode(200)
  post_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  try {
    assertPermission(session, PERMISSIONS.NIGHT_AUDIT_RUN);
    const result = await runNightAudit({ userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } });
    return serialize(result);
  } catch (err) {
    if (err instanceof HttpException) throw err;
    if (err instanceof QaimeDayCloseBlockedError) {
      throw new HttpException({ error: err.message, code: err.code, gaps: err.gaps }, err.status);
    }
    if (err instanceof QaimeDayCloseUnreachableError) {
      throw new HttpException({ error: err.message, code: err.code }, err.status);
    }
    throw err;
  }
    });
  }
}
