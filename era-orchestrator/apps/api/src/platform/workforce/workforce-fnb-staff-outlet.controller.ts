import { Body, Controller, Get, Param, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { IsArray, IsBoolean, IsOptional, IsString } from "class-validator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { OrganizationId } from "../../common/org-id.decorator";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermissions } from "../../common/decorators/permissions.decorator";
import { CP_PERMISSION } from "../../auth/cp-permissions";
import type { EraJwtPayload } from "../../auth/jwt-payload.type";
import { WorkforceFnbStaffOutletService } from "./workforce-fnb-staff-outlet.service";

class ReplaceFnbOutletsDto {
  @IsArray()
  @IsString({ each: true })
  outletCodes!: string[];

  @IsOptional()
  @IsString()
  primaryOutletCode?: string | null;
}

@ApiTags("platform-workforce-fnb-outlets")
@ApiBearerAuth("bearer")
@Controller("platform/v1/workforce/employments/:employmentId/fnb-outlets")
@UseGuards(PermissionsGuard)
export class WorkforceFnbStaffOutletController {
  constructor(private readonly outlets: WorkforceFnbStaffOutletService) {}

  @Get()
  @RequirePermissions(CP_PERMISSION.API_WORKFORCE_READ)
  list(
    @OrganizationId() organizationId: string,
    @Param("employmentId") employmentId: string,
  ) {
    return this.outlets.listEditorForEmployment(organizationId, employmentId);
  }

  @Put()
  @RequirePermissions(CP_PERMISSION.API_WORKFORCE_HIRE)
  replace(
    @OrganizationId() organizationId: string,
    @Param("employmentId") employmentId: string,
    @Body() body: ReplaceFnbOutletsDto,
    @CurrentUser() user: EraJwtPayload,
  ) {
    return this.outlets.replaceForEmployment(
      organizationId,
      employmentId,
      {
        outletCodes: body.outletCodes,
        primaryOutletCode: body.primaryOutletCode,
      },
      { actorUserId: user.sub, actorEmploymentId: null, elevated: false },
    );
  }
}