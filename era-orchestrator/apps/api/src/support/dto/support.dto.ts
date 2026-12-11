import { IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { SUPPORT_CATEGORIES, SUPPORT_CONVERSATION_STATUSES, SUPPORT_ITEM_STATUSES, SUPPORT_LOCALES } from "../support.types";

export class CreateSupportConversationDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  satellite?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  pagePath?: string;

  @IsOptional()
  @IsIn([...SUPPORT_LOCALES])
  locale?: string;
}

export class PostSupportMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  body!: string;
}

export class PatchSupportConversationDto {
  @IsOptional()
  @IsIn([...SUPPORT_CONVERSATION_STATUSES])
  status?: string;

  @IsOptional()
  @IsIn([...SUPPORT_CATEGORIES])
  category?: string;
}

export class PatchSupportItemDto {
  @IsOptional()
  @IsIn([...SUPPORT_ITEM_STATUSES])
  status?: string;

  @IsOptional()
  @IsIn(["LOW", "MEDIUM", "HIGH", "CRITICAL"])
  severity?: string;
}

export class AdminReplyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  body!: string;
}
