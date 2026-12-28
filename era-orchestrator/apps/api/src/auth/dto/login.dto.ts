import {
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
  ValidateIf,
} from "class-validator";

export class LoginDto {
  /** Login, phone, or email (preferred for satellites and staff forms). */
  @IsOptional()
  @IsString()
  @MinLength(1)
  identifier?: string;

  @ValidateIf((o: LoginDto) => !o.identifier?.trim())
  @IsEmail()
  email?: string;

  @IsString()
  @MinLength(1)
  password!: string;

  /** Optional org context; defaults to first membership. */
  @IsOptional()
  @IsUUID()
  organizationId?: string;
}
