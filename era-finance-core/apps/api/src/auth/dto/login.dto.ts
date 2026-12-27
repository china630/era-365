import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MinLength,
  ValidateIf,
} from "class-validator";

const ORG_NO_PATTERN = /^[1-9][0-9]{5}$/;

export class LoginDto {
  @ApiPropertyOptional({ description: "Login, phone, or email" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  identifier?: string;

  @ApiPropertyOptional()
  @ValidateIf((o: LoginDto) => !o.identifier?.trim())
  @IsEmail()
  email?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  password!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  @ApiPropertyOptional({ description: "Six-digit public organization code (ERA ID)" })
  @IsOptional()
  @IsString()
  @Matches(ORG_NO_PATTERN)
  orgNo?: string;

  @ApiPropertyOptional({ description: "Alias for identifier on industry-style login forms" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  login?: string;
}
