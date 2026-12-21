import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { CP_PERMISSION } from "../auth/cp-permissions";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../common/guards/permissions.guard";
import { SuperAdminGuard } from "../common/guards/super-admin.guard";
import { SitePseoService } from "./site-pseo.service";

@UseGuards(JwtAuthGuard, SuperAdminGuard, PermissionsGuard)
@RequirePermissions(CP_PERMISSION.ADMIN_PLATFORM)
@Controller("v1/admin/pseo")
export class AdminSitePseoController {
  constructor(private readonly pseo: SitePseoService) {}

  @Post("sync")
  sync(@Query("force") force?: string) {
    return this.pseo.syncFromRepo(force === "1" || force === "true");
  }

  @Get()
  list(
    @Query("cluster") cluster?: string,
    @Query("locale") locale?: string,
    @Query("status") status?: string,
    @Query("q") q?: string,
  ) {
    return this.pseo.listAdmin({ cluster, locale, status, q });
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.pseo.getAdmin(id);
  }

  @Post()
  create(@Body() body: Record<string, unknown>) {
    return this.pseo.createAdmin(body ?? {});
  }

  @Patch(":id")
  patch(@Param("id") id: string, @Body() body: Record<string, unknown>) {
    return this.pseo.patchAdmin(id, body ?? {});
  }

  @Post(":id/publish")
  publish(@Param("id") id: string) {
    return this.pseo.setStatus(id, "PUBLISHED");
  }

  @Post(":id/unpublish")
  unpublish(@Param("id") id: string) {
    return this.pseo.setStatus(id, "DRAFT");
  }

  @Post(":id/archive")
  archive(@Param("id") id: string) {
    return this.pseo.setStatus(id, "ARCHIVED");
  }
}
