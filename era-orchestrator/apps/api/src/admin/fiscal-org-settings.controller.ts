import { CP_PERMISSION } from "../auth/cp-permissions";
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from "@nestjs/common";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../common/guards/permissions.guard";
import { SuperAdminGuard } from "../common/guards/super-admin.guard";
import { PatchFiscalOrgSettingsDto } from "./dto/patch-fiscal-org-settings.dto";
import { FiscalOrgSettingsService } from "./fiscal-org-settings.service";

@UseGuards(JwtAuthGuard, SuperAdminGuard, PermissionsGuard)
@RequirePermissions(CP_PERMISSION.ADMIN_PLATFORM)
@Controller("v1/admin/orgs/:orgId/fiscal-settings")
export class FiscalOrgSettingsController {
  constructor(private readonly service: FiscalOrgSettingsService) {}

  @Get()
  get(@Param("orgId", ParseUUIDPipe) orgId: string) {
    return this.service.get(orgId);
  }

  @Patch()
  patch(
    @Param("orgId", ParseUUIDPipe) orgId: string,
    @Body() body: PatchFiscalOrgSettingsDto,
  ) {
    return this.service.patch(orgId, body);
  }
}