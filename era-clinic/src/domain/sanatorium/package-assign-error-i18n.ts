import { MAX_PACKAGE_ASSIGN_LINES } from "@/domain/sanatorium/package-assign-limits";

/**
 * Server PackageAssignError.code → patientCard key (az/ru/en).
 * Codes that already had a richer sentence point at that existing key.
 */
export const PACKAGE_ASSIGN_ERROR_KEYS = {
  QUOTA_EXCEEDED: "packageAssignErrQuotaExceeded",
  NOT_IN_PACKAGE: "packageAssignErrNotInPackage",
  EPISODE_MISMATCH: "packageAssignErrEpisodeMismatch",
  NOT_FOUND: "packageAssignErrNotFound",
  NOT_OPEN: "packageAssignErrNotOpen",
  NO_PROGRAM: "packageAssignErrNoProgram",
  POOL_NOT_ASSIGNABLE: "packageAssignErrPoolNotAssignable",
  ALIAS_SKU_REQUIRED: "packageAssignErrAliasSkuRequired",
  ALIAS_SKU_NOT_ELIGIBLE: "packageAssignErrAliasNotEligible",
  POOL_SKU_NOT_ELIGIBLE: "packageAssignErrPoolSkuNotEligible",
  INVALID: "packageAssignErrInvalid",
  UNKNOWN_TYPE: "packageAssignErrUnknownType",
  QUOTA_REMAINING: "packageAssignQuotaRemaining",
  TRANSFER_NOT_SKU: "packageAssignTransferNotSku",
  TRANSFER_SKU_MISMATCH: "packageAssignTransferNotSku",
  NOT_IN_PROCEDURES: "packageAssignNotInProcedures",
  CABIN_SEX: "packageAssignMissCabinSex",
  STAY_QTY_EXCEEDED: "staySeatMaxExceeded",
  MASSEUR_NOT_SKILLED: "masseurNotSkilled",
  NO_CABIN: "packageAssignNoCabin",
  PLACE_FAILED: "packageAssignPlaceFailed",
  NO_SERVICE: "packageAssignNoService",
  LAB_ALREADY_OPEN: "packageAssignLabOpen",
  LAB_UNPAID_EXISTS: "labUnpaidCheque",
  LAB_BROUGHT_IN_COVERS: "labBroughtInCovers",
  BROUGHT_IN_ACCEPTED: "labBroughtInCovers",
  LAB_ONE: "packageAssignLabOne",
  REASON_REQUIRED: "packageAssignErrReasonRequired",
  INVALID_STATUS: "packageAssignErrInvalidStatus",
  NOT_PAID: "packageAssignErrNotPaid",
  FOLIO_REVERSE_FAILED: "packageAssignErrFolioReverseFailed",
  ORDER_IDS_REQUIRED: "packageAssignErrOrderIdsRequired",
  NOTHING_CHARGED: "packageAssignErrNothingCharged",
  NOT_REPLACEABLE: "packageAssignErrNotReplaceable",
  TARGET_NOT_PHYSIO: "packageAssignErrTargetNotPhysio",
  INSUFFICIENT_UNUSED: "packageAssignErrInsufficientUnused",
  INSUFFICIENT_ACTIVE: "packageAssignErrInsufficientActive",
  OUT_OF_PACKAGE_FORBIDDEN: "packageAssignErrOutOfPackage",
  CHECKED_IN_LOCKED: "packageAssignErrCheckedInLocked",
  NOT_TRANSFER: "packageAssignErrNotTransfer",
  NO_PREDECESSOR: "packageAssignErrNoPredecessor",
  NO_PRICE: "labExtraNoPrice",
  CONTRAINDICATED: "packageAssignErrContraindicated",
  CONTRAINDICATION_OVERRIDE_FORBIDDEN: "packageAssignErrContraOverrideForbidden",
  CONTRAINDICATION_OVERRIDE_REASON_REQUIRED: "packageAssignErrContraOverrideReason",
  PROCEDURE_INACTIVE: "packageAssignErrProcedureInactive",
  SITE_UNKNOWN: "packageAssignErrSiteUnknown",
  SITE_NOT_ALLOWED: "packageAssignErrSiteNotAllowed",
  SITE_INACTIVE: "packageAssignErrSiteInactive",
  SITE_APPLY_MODE: "packageAssignErrSiteApplyMode",
  SITE_LATERALITY: "packageAssignErrSiteLaterality",
  PHYSIO_FIELDS: "packageAssignErrPhysioFields",
  TOO_MANY_LINES: "packageAssignErrTooManyLines",
  START_BEFORE_YESTERDAY: "packageAssignErrStartBeforeYesterday",
  START_NOT_EMPTY: "packageAssignErrStartNotEmpty",
  PRICE_MISSING: "packageAssignErrPriceMissing",
  CARE_TEAM_REQUIRED: "packageAssignNoCareTeam",
  ANAMNESIS_REQUIRED: "packageAssignNoAnamnesis",
  EPISODE_SCOPE: "packageAssignEpisodeScope",
} as const;

export type PackageAssignErrorCode = keyof typeof PACKAGE_ASSIGN_ERROR_KEYS;

type ErrorTranslator = (key: string, values?: Record<string, string>) => string;

export function packageAssignErrorKey(code: string | null | undefined): string | null {
  if (!code) return null;
  const key = PACKAGE_ASSIGN_ERROR_KEYS[code as PackageAssignErrorCode];
  return key ?? null;
}

/** Localized sentence for a server code. Null when this card has no mapping. */
export function mapPackageAssignError(
  code: string | null | undefined,
  serverError: string,
  t: ErrorTranslator,
): string | null {
  const key = packageAssignErrorKey(code);
  if (!key || !code) return null;
  if (code === "CONTRAINDICATED") {
    const part = serverError.replace(/^Contraindicated:\s*/i, "").trim();
    return t(key, { part: part || "—" });
  }
  if (code === "TOO_MANY_LINES") {
    const match = /at most (\d+)/i.exec(serverError);
    return t(key, { max: match?.[1] ?? String(MAX_PACKAGE_ASSIGN_LINES) });
  }
  if (code === "QUOTA_REMAINING" || code === "STAY_QTY_EXCEEDED" || code === "NO_CABIN") {
    return null;
  }
  return t(key);
}
