import { IsIn, IsOptional } from "class-validator";

export class PatchFiscalOrgSettingsDto {
  @IsOptional()
  @IsIn(["ORDINARY_SALE", "PREPAY_RECEIPT"])
  depositFiscalMode?: "ORDINARY_SALE" | "PREPAY_RECEIPT";

  @IsOptional()
  @IsIn(["PER_TENDER", "SINGLE"])
  mixedTenderReceiptMode?: "PER_TENDER" | "SINGLE";
}