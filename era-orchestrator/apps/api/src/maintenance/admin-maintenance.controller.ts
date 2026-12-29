import {
  Body,
  Controller,
  Get,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import type { Response } from "express";
import { z } from "zod";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { SuperAdminGuard } from "../common/guards/super-admin.guard";
import type { EraJwtPayload } from "../auth/jwt-payload.type";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import {
  MAINTENANCE_SCOPE_IDS,
  maintenanceStateSchema,
} from "@era/contracts/maintenance";
import { MaintenanceService } from "./maintenance.service";

const patchSchema = z.object({
  scopes: z
    .object(
      Object.fromEntries(
        MAINTENANCE_SCOPE_IDS.map((id) => [id, z.boolean().optional()]),
      ),
    )
    .partial(),
  message: maintenanceStateSchema.shape.message,
  estimatedEndAt: maintenanceStateSchema.shape.estimatedEndAt,
});

@ApiTags("admin")
@ApiBearerAuth("bearer")
@UseGuards(JwtAuthGuard, SuperAdminGuard)
@Controller("v1/admin/maintenance")
export class AdminMaintenanceController {
  constructor(private readonly maintenance: MaintenanceService) {}

  @Get()
  @ApiOperation({ summary: "Maintenance scopes + copy (platform super-admin)" })
  getState() {
    return this.maintenance.getAdminView();
  }

  @Post()
  @ApiOperation({ summary: "Update maintenance toggles and user-facing message" })
  update(
    @Body() body: unknown,
    @CurrentUser() user: EraJwtPayload,
  ) {
    const parsed = patchSchema.parse(body);
    return this.maintenance.updateFromAdmin(
      {
        scopes: parsed.scopes,
        message: parsed.message,
        estimatedEndAt: parsed.estimatedEndAt,
      },
      user.sub,
    );
  }

  @Post("bypass-cookie")
  @ApiOperation({
    summary: "Mint 12h signed bypass cookie for edge maintenance (super-admin)",
  })
  bypassCookie(@CurrentUser() user: EraJwtPayload, @Res({ passthrough: true }) res: Response) {
    const cookie = this.maintenance.issueBypassCookie(user.sub);
    const secure = process.env.NODE_ENV === "production";
    res.cookie(cookie.name, cookie.value, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      maxAge: cookie.maxAge * 1000,
      path: "/",
    });
    return { ok: true, expiresInSeconds: cookie.maxAge };
  }
}