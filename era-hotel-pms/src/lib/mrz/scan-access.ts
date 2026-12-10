import { PERMISSIONS, ROLE_CODES } from "@/lib/auth/permissions";

/** Paid catalog SKU. Settings do not purchase it. */
export const HOTEL_PASSPORT_SCAN_MODULE = "hotel_passport_scan";

/**
 * System roles that receive `api:guests.mrz` when the hotel turns the
 * integration setting on. Other roles stay explicit in Settings → Access.
 */
export const MRZ_DEFAULT_GRANT_ROLES = [
  ROLE_CODES.HOTEL_ADMIN,
  ROLE_CODES.RECEPTIONIST,
] as const;

export type MrzScanBlockReason = "forbidden" | "module_inactive" | "setting_off";

export type MrzScanDecision =
  | { ok: true }
  | { ok: false; reason: MrzScanBlockReason };

/**
 * Module is required for everyone, including platform super-admin.
 * Super-admin keeps scan access without the org setting and without a role grant.
 * Staff need the permission and the org setting.
 */
export function decideMrzScan(input: {
  isPlatformSuperAdmin: boolean;
  hasPermission: boolean;
  settingEnabled: boolean;
  moduleActive: boolean;
}): MrzScanDecision {
  if (!input.moduleActive) return { ok: false, reason: "module_inactive" };
  if (input.isPlatformSuperAdmin) return { ok: true };
  if (!input.hasPermission) return { ok: false, reason: "forbidden" };
  if (!input.settingEnabled) return { ok: false, reason: "setting_off" };
  return { ok: true };
}

export type MrzScanButton =
  | { state: "hidden" }
  | { state: "disabled"; reason: "loading" | "module" | "setting" }
  | { state: "enabled" };

/** i18n key under guestCard and reservationCard. Null when the button is enabled or hidden. */
export function mrzScanTitleKey(
  button: MrzScanButton,
): "mrzChecking" | "mrzModuleOff" | "mrzSettingOff" | null {
  if (button.state !== "disabled") return null;
  if (button.reason === "module") return "mrzModuleOff";
  if (button.reason === "setting") return "mrzSettingOff";
  return "mrzChecking";
}

/** UI twin of decideMrzScan. Unknown module/setting stays disabled. */
export function mrzScanButtonState(input: {
  isPlatformSuperAdmin: boolean;
  hasPermission: boolean;
  settingEnabled: boolean | null;
  moduleActive: boolean | null;
}): MrzScanButton {
  if (!input.isPlatformSuperAdmin && !input.hasPermission) return { state: "hidden" };
  if (input.moduleActive == null || input.settingEnabled == null) {
    return { state: "disabled", reason: "loading" };
  }
  const decision = decideMrzScan({
    isPlatformSuperAdmin: input.isPlatformSuperAdmin,
    hasPermission: input.hasPermission,
    settingEnabled: input.settingEnabled,
    moduleActive: input.moduleActive,
  });
  if (decision.ok) return { state: "enabled" };
  if (decision.reason === "module_inactive") return { state: "disabled", reason: "module" };
  if (decision.reason === "setting_off") return { state: "disabled", reason: "setting" };
  return { state: "hidden" };
}

export class MrzScanDisabledError extends Error {
  readonly code: "MRZ_MODULE_INACTIVE" | "MRZ_SETTING_OFF" | "MRZ_FORBIDDEN";

  constructor(reason: MrzScanBlockReason) {
    const code =
      reason === "module_inactive"
        ? "MRZ_MODULE_INACTIVE"
        : reason === "setting_off"
          ? "MRZ_SETTING_OFF"
          : "MRZ_FORBIDDEN";
    super(code);
    this.name = "MrzScanDisabledError";
    this.code = code;
  }
}

export function assertMrzScanAllowed(input: {
  isPlatformSuperAdmin: boolean;
  hasPermission: boolean;
  settingEnabled: boolean;
  moduleActive: boolean;
}): void {
  const decision = decideMrzScan(input);
  if (!decision.ok) throw new MrzScanDisabledError(decision.reason);
}

/** Audit payload: identity fields, never the raw MRZ lines. */
export function mrzAuditChanges(input: {
  currentGuestId?: string | null;
  checksOk: boolean | null;
  matchKind: string;
  documentNumber?: string | null;
  nationality?: string | null;
  birthDate?: string | null;
  matchedGuestId?: string | null;
}): Record<string, unknown> {
  return {
    permission: PERMISSIONS.GUESTS_MRZ,
    currentGuestId: input.currentGuestId ?? null,
    checksOk: input.checksOk,
    matchKind: input.matchKind,
    documentNumber: input.documentNumber ?? null,
    nationality: input.nationality ?? null,
    birthDate: input.birthDate ?? null,
    matchedGuestId: input.matchedGuestId ?? null,
  };
}
