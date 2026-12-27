import { IsIn, IsOptional, IsString, MinLength } from "class-validator";

export class SyncStaffCredentialDto {
  @IsString()
  @MinLength(1)
  userId!: string;

  @IsString()
  @MinLength(1)
  passwordHash!: string;

  @IsIn(["replace"])
  mode!: "replace";

  @IsOptional()
  @IsString()
  label?: string;
}