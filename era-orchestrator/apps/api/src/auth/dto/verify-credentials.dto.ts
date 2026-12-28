import {
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
  ValidateIf,
} from "class-validator";

export class VerifyCredentialsDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  identifier?: string;

  @ValidateIf((o: VerifyCredentialsDto) => !o.identifier?.trim())
  @IsEmail()
  email?: string;

  @IsString()
  @MinLength(1)
  password!: string;

  @IsOptional()
  @IsUUID()
  organizationId?: string;
}