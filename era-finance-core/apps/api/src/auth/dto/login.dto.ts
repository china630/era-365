import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
  ValidateIf,
} from "class-validator";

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
}
