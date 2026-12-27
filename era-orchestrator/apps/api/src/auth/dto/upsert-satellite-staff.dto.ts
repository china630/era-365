import { IsEmail, IsIn, IsOptional, IsString, IsUUID, MinLength } from "class-validator";
import { UserRole } from "@era365/database";

const MEMBERSHIP_ROLES = [
  UserRole.OWNER,
  UserRole.ADMIN,
  UserRole.USER,
  UserRole.ACCOUNTANT,
] as const;

export class UpsertSatelliteStaffDto {
  @IsUUID()
  organizationId!: string;

  @IsString()
  @MinLength(1)
  login!: string;

  @IsString()
  @MinLength(4)
  plainPassword!: string;

  @IsOptional()
  @IsUUID()
  platformUserId?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsIn(MEMBERSHIP_ROLES)
  membershipRole?: (typeof MEMBERSHIP_ROLES)[number];
}

export class SetStaffPlainPasswordDto {
  @IsUUID()
  userId!: string;

  @IsString()
  @MinLength(4)
  plainPassword!: string;
}