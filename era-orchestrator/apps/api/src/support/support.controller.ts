import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { EraJwtPayload } from "../auth/jwt-payload.type";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { CreateSupportConversationDto, PostSupportMessageDto } from "./dto/support.dto";
import { SupportService } from "./support.service";

@ApiTags("support")
@ApiBearerAuth("bearer")
@Controller("v1/support")
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Post("conversations")
  create(@CurrentUser() user: EraJwtPayload, @Body() dto: CreateSupportConversationDto) {
    return this.support.createConversation(user, dto);
  }

  @Get("conversations")
  list(@CurrentUser() user: EraJwtPayload) {
    return this.support.listMine(user);
  }

  @Get("conversations/:id")
  get(@CurrentUser() user: EraJwtPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.support.getMine(user, id);
  }

  @Post("conversations/:id/messages")
  post(
    @CurrentUser() user: EraJwtPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PostSupportMessageDto,
  ) {
    return this.support.postMessage(user, id, dto.body);
  }
}
