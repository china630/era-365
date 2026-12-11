import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { EraJwtPayload } from "../auth/jwt-payload.type";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { SuperAdminGuard } from "../common/guards/super-admin.guard";
import { AdminReplyDto, PatchSupportConversationDto, PatchSupportItemDto } from "./dto/support.dto";
import { SupportService } from "./support.service";

@ApiTags("support-admin")
@ApiBearerAuth("bearer")
@UseGuards(JwtAuthGuard, SuperAdminGuard)
@Controller("v1/support/admin")
export class SupportAdminController {
  constructor(private readonly support: SupportService) {}

  @Get("conversations")
  conversations(
    @Query("channel") channel?: string,
    @Query("status") status?: string,
    @Query("category") category?: string,
  ) {
    return this.support.listAdminConversations({ channel, status, category });
  }

  @Get("conversations/:id")
  conversation(@Param("id", ParseUUIDPipe) id: string) {
    return this.support.getAdminConversation(id);
  }

  @Patch("conversations/:id")
  patchConversation(
    @CurrentUser() user: EraJwtPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PatchSupportConversationDto,
  ) {
    return this.support.patchConversation(user, id, dto);
  }

  @Post("conversations/:id/reply")
  reply(
    @CurrentUser() user: EraJwtPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AdminReplyDto,
  ) {
    return this.support.adminReply(user, id, dto.body);
  }

  @Get("items")
  items(
    @Query("type") type?: string,
    @Query("status") status?: string,
    @Query("satellite") satellite?: string,
  ) {
    return this.support.listItems({ type, status, satellite });
  }

  @Patch("items/:id")
  patchItem(
    @CurrentUser() user: EraJwtPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PatchSupportItemDto,
  ) {
    return this.support.patchItem(user, id, dto);
  }

  @Get("reports")
  reports() {
    return this.support.listReports();
  }

  @Post("reports/generate")
  generate() {
    return this.support.generateHourlyReport();
  }
}
