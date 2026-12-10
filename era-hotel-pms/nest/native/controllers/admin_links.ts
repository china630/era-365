import { Controller, Get, HttpCode, HttpException, Patch, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { fetchCpChannels, patchCpChannel } from "@/lib/cp-channels-client";
import { resolveOperatingMode } from "@era/satellite-kit";
import { requestOrganizationId } from "@/lib/request-organization";

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminLinksController {
  @Get("api/admin/links")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
    const channels = await fetchCpChannels();
    const mode = await resolveOperatingMode(requestOrganizationId()).catch(() => null);
    return {
      ...channels,
      operatingMode: mode,
    };
  
    });
    }

  @Patch("api/admin/links")
  @HttpCode(200)
  patch_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.SCREEN_SETTINGS);
    const body = (httpReq.body == null || httpReq.body === '' ? {} : httpReq.body) as { channelId?: string; enabled?: boolean };
    if (!body.channelId || typeof body.enabled !== "boolean") {
      throw new HttpException({ error: "channelId and enabled required" }, 400);
    }
    const result = await patchCpChannel(body.channelId, body.enabled);
    if (!result.ok) {
      throw new HttpException({ error: "Channel update failed", status: result.status }, (
        { status: result.status >= 400 ? result.status : 502 }).status ?? 200);
    }
    return { ok: true };
  
    });
    }
}
