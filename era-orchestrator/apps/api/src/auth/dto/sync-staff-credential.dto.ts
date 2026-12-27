import { IsIn, IsOptional, IsString, MinLength } from "class-validator";

export class SyncStaffCredentialDto {
  @IsString()
  @MinLength(1)
  userId!: string;

  @IsString()
  @MinLength(1)
  passwordHash!: string;

  @IsIn(["replace", "add_alternate"])
  mode!: "replace" | "add_alternate";

  @IsOptional()
  @IsString()
  label?: string;
}