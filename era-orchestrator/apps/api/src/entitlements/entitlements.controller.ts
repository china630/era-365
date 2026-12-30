import { Body, Controller, Post } from "@nestjs/common";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import { EntitlementsService } from "./entitlements.service";
import type { ValidateEntitlementRequest } from "./dto/validate-entitlement.dto";

/**
 * Finance presents CONTROL_PLANE_SERVICE_TOKEN; industry satellites present SATELLITE_EVENT_SERVICE_TOKEN.
 */
@ServiceAuth("controlPlaneOrSatellite")
@Controller("internal/v1/entitlements")
export class EntitlementsController {
  constructor(private readonly entitlements: EntitlementsService) {}

  @Post("validate")
  validate(@Body() body: ValidateEntitlementRequest) {
    return this.entitlements.validate(body);
  }
}