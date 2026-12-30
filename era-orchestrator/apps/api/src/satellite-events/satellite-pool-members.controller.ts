import {
  BadRequestException,
  Controller,
  Get,
  Query,
} from "@nestjs/common";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import { SatelliteEndpointRegistryService } from "./satellite-endpoint-registry.service";

/**
 * Satellite cron / pool self-identity: list org UUIDs on this process URL.
 * Auth: SATELLITE_EVENT_SERVICE_TOKEN (Bearer or x-service-token).
 */
@ServiceAuth("satelliteEventOnly")
@Controller("v1/internal/satellite-pool")
export class SatellitePoolMembersController {
  constructor(private readonly registry: SatelliteEndpointRegistryService) {}

  @Get("members")
  async listMembers(
    @Query("satelliteKey") satelliteKey: string | undefined,
    @Query("baseUrl") baseUrl: string | undefined,
  ) {
    const key = satelliteKey?.trim() ?? "";
    const url = baseUrl?.trim() ?? "";
    if (!key || !url) {
      throw new BadRequestException("satelliteKey and baseUrl required");
    }
    const organizationIds = await this.registry.listOrganizationIdsByEndpoint({
      satelliteKey: key,
      baseUrl: url,
    });
    return { organizationIds };
  }
}