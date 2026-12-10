import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from "zod";
import { previewAutoBar, applyAutoBar } from "@/lib/services/auto-bar-engine.service";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";

const querySchema = z.object({
  from: z.string(),
  to: z.string(),
  roomTypeId: z.string().optional(),
  baseAmount: z.coerce.number().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminAutoBarController {
  @Get("api/admin/auto-bar")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.YIELD_ADMIN);
    const url = requestUrl;
    const params = querySchema.parse({
      from: url.searchParams.get("from"),
      to: url.searchParams.get("to"),
      roomTypeId: url.searchParams.get("roomTypeId") ?? undefined,
      baseAmount: url.searchParams.get("baseAmount") ?? undefined,
    });
    const preview = await previewAutoBar({
      from: new Date(params.from),
      to: new Date(params.to),
      roomTypeId: params.roomTypeId,
      baseAmount: params.baseAmount,
    });
    return preview;
  
    });
    }

  @Post("api/admin/auto-bar")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.YIELD_ADMIN);
    const body = querySchema.extend({ dryRun: z.boolean().optional() }).parse(
      httpReq.body,
    );
    const result = await applyAutoBar({
      from: new Date(body.from),
      to: new Date(body.to),
      roomTypeId: body.roomTypeId,
      baseAmount: body.baseAmount,
      dryRun: body.dryRun,
    });
    return result;
  
    });
    }
}
