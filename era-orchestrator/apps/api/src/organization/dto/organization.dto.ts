import { UserRole } from "@era365/database";
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  Validate,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from "class-validator";

@ValidatorConstraint({ name: "notOwnerAssignment", async: false })
class NotOwnerAssignmentConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (value == null || value === "") return true;
    return String(value).toUpperCase() !== UserRole.OWNER;
  }

  defaultMessage(): string {
    return "CANNOT_ASSIGN_OWNER";
  }
}

export class JoinOrgDto {
  taxId!: string;
  message?: string;
}

export class ApproveAccessDto {
  @IsOptional()
  @IsEnum(UserRole)
  @Validate(NotOwnerAssignmentConstraint)
  role?: UserRole;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Validate(NotOwnerAssignmentConstraint)
  organizationRoleCode?: string;
}

export class TransferOwnershipDto {
  newOwnerUserId!: string;
}

export class DeactivateMemberDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class RestoreMemberDto {
  @IsOptional()
  @IsEnum(UserRole)
  @Validate(NotOwnerAssignmentConstraint)
  role?: UserRole;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Validate(NotOwnerAssignmentConstraint)
  organizationRoleCode?: string;
}

export class CreateInviteDto {
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsEnum(UserRole)
  @Validate(NotOwnerAssignmentConstraint)
  role?: UserRole;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Validate(NotOwnerAssignmentConstraint)
  organizationRoleCode?: string;
}
