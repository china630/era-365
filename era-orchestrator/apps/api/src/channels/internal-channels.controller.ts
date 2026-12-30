import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UnauthorizedException,
} from "@nestjs/common";
import { SatelliteChannelKind } from "@era365/database";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import { SatelliteChannelsService } from "./satellite-channels.service";

/** S2S channel gate (satellite or finance service bearer). */
@ServiceAuth("controlPlaneOrSatellite")
@Controller("v1/internal/channels")
export class InternalChannelsController {
  constructor(private readonly channels: SatelliteChannelsService) {}

  @Get()
  list(
    @Headers("x-organization-id") organizationId: string | undefined,
    @Query("organizationId") organizationIdQuery?: string,
  ) {
    const orgId = (organizationId ?? organizationIdQuery ?? "").trim();
    if (!orgId) throw new UnauthorizedException("X-Organization-Id required");
    return this.channels.listForOrganization(orgId);
  }

  @Get("check")
  async check(
    @Query("fromOrgId") fromOrgId: string,
    @Query("fromSatelliteKey") fromSatelliteKey: string,
    @Query("toOrgId") toOrgId: string,
    @Query("toSatelliteKey") toSatelliteKey: string,
    @Query("kind") kind: string,
  ) {
    const enabled = await this.channels.isEnabled({
      fromOrgId,
      fromSatelliteKey,
      toOrgId,
      toSatelliteKey,
      kind: kind as SatelliteChannelKind,
    });
    return { enabled };
  }

  @Patch(":channelId")
  patch(
    @Headers("x-organization-id") organizationId: string | undefined,
    @Param("channelId", ParseUUIDPipe) channelId: string,
    @Body() body: { enabled?: boolean },
  ) {
    const orgId = (organizationId ?? "").trim();
    if (!orgId) throw new UnauthorizedException("X-Organization-Id required");
    return this.channels.acceptorDisable(orgId, channelId, body.enabled === true);
  }
}