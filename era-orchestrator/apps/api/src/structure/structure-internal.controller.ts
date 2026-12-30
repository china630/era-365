import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Post,
} from "@nestjs/common";
import { Public } from "../auth/decorators/public.decorator";
import { StructureService } from "./structure.service";
import { assertMatchingServiceToken } from "../common/utils/internal-service-token.util";

/**
 * Satellite → CP commercial outlet register (service token).
 * Used when ops creates an outlet in-sat so billing allowlist stays in sync.
 * @Public() skips user JWT; assertMatchingServiceToken in-handler (F&B/retail callers).
 */
@Public()
@Controller("v1/internal/structure")
export class StructureInternalController {
  constructor(private readonly structure: StructureService) {}

  @Post("outlets/sync-fnb")
  async syncFnbOutlets(
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-service-token") xServiceToken: string | undefined,
    @Body() body: { organizationId?: string },
  ) {
    assertMatchingServiceToken(authorization, xServiceToken);
    const organizationId = body.organizationId?.trim() ?? "";
    if (!organizationId) {
      throw new BadRequestException("organizationId required");
    }
    return this.structure.backfillFnbCommercialOutlets(organizationId);
  }

  @Post("outlets/upsert")
  async upsertOutlet(
    @Headers("authorization") authorization: string | undefined,
    @Headers("x-service-token") xServiceToken: string | undefined,
    @Body()
    body: {
      organizationId: string;
      satelliteKey: string;
      code: string;
      name: string;
    },
  ) {
    assertMatchingServiceToken(authorization, xServiceToken);
    return this.structure.upsertOutletFromSatellite(body);
  }
}