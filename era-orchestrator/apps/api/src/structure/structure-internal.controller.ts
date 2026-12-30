import {
  BadRequestException,
  Body,
  Controller,
  Post,
} from "@nestjs/common";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import { StructureService } from "./structure.service";

/**
 * Satellite → CP commercial outlet register (service token).
 * Used when ops creates an outlet in-sat so billing allowlist stays in sync.
 */
@ServiceAuth("controlPlaneOrSatellite")
@Controller("v1/internal/structure")
export class StructureInternalController {
  constructor(private readonly structure: StructureService) {}

  @Post("outlets/sync-fnb")
  async syncFnbOutlets(@Body() body: { organizationId?: string }) {
    const organizationId = body.organizationId?.trim() ?? "";
    if (!organizationId) {
      throw new BadRequestException("organizationId required");
    }
    return this.structure.backfillFnbCommercialOutlets(organizationId);
  }

  @Post("outlets/upsert")
  async upsertOutlet(
    @Body()
    body: {
      organizationId: string;
      satelliteKey: string;
      code: string;
      name: string;
    },
  ) {
    return this.structure.upsertOutletFromSatellite(body);
  }
}