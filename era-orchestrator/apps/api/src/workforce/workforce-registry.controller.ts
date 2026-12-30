import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
} from "@nestjs/common";
import { ServiceAuth } from "../common/auth/service-auth.decorator";
import { LinkFinanceEmployeeDto } from "./dto/link-finance-employee.dto";
import { WorkforceRegistryService } from "./workforce-registry.service";

@ServiceAuth("controlPlaneOrSatellite")
@Controller("internal/v1/workforce")
export class WorkforceRegistryController {
  constructor(private readonly registry: WorkforceRegistryService) {}

  @Get("owners/:ownerUserId/assignments")
  listForOwner(@Param("ownerUserId", ParseUUIDPipe) ownerUserId: string) {
    return this.registry.listForOwner(ownerUserId);
  }

  @Get("organizations/:organizationId/assignments")
  listForOrg(@Param("organizationId", ParseUUIDPipe) organizationId: string) {
    return this.registry.listForOrganization(organizationId);
  }

  @Patch("employments/:employmentId/finance-link")
  linkFinanceEmployee(
    @Param("employmentId", ParseUUIDPipe) employmentId: string,
    @Body() body: LinkFinanceEmployeeDto,
  ) {
    return this.registry.linkFinanceEmployee(
      employmentId,
      body.financeEmployeeId,
    );
  }
}