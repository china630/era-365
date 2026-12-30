import { Body, Controller, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { ServiceAuth } from "../../common/auth/service-auth.decorator";
import { ReferenceDataService } from "./reference-data.service";
import { ValidateReferenceDataKeyDto } from "./dto/validate-reference-data-key.dto";

@ApiTags("platform-reference-data")
@Controller("platform/reference-data/v1")
export class ReferenceDataController {
  constructor(private readonly referenceData: ReferenceDataService) {}

  /**
   * ERA Data Hub key validation. Finance / CP callers may send
   * `x-control-plane-service-token` or Authorization Bearer (CONTROL_PLANE_SERVICE_TOKEN).
   */
  @ServiceAuth("financeControlPlaneHeader")
  @Post("validate-key")
  @ApiOperation({ summary: "Validate ERA Data Hub API key (internal)" })
  async validateKey(@Body() body: ValidateReferenceDataKeyDto) {
    return this.referenceData.validateKey(body);
  }
}