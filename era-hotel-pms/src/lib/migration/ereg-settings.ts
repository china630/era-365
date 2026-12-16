import { createGmsSecretBox, type GmsSecretBox } from "@/lib/compliance/gms-otp";
import { PORTAL_PAGE_SIZES, type PortalPageSize } from "@/lib/migration/ereg-list-html";
import type { GmsServiceHours } from "@/lib/migration/gms-service-hours";

export type MigrationSettingsInput = {
  username: string;
  /** Empty keeps the stored password. */
  password?: string;
  portalAddressId: string;
  portalAddressLabel: string;
  stayPeriodDays: number;
  arrivalReasonCode: string;
  applicantPersonCode: string;
  notificationLanguage: string;
  /** Omitted keeps the saved hotel schedule. */
  serviceHours?: GmsServiceHours;
  pollIntervalMinutes?: number;
  registrationDeadlineDays?: number;
  registrationDeadlineKind?: "CALENDAR" | "WORKING";
  portalPageSize?: number;
};

export type MigrationDeskPolicy = {
  pollIntervalMinutes: number;
  registrationDeadlineDays: number;
  registrationDeadlineKind: "CALENDAR" | "WORKING";
  portalPageSize: PortalPageSize;
};

export const DEFAULT_DESK_POLICY: MigrationDeskPolicy = {
  pollIntervalMinutes: 15,
  registrationDeadlineDays: 15,
  registrationDeadlineKind: "CALENDAR",
  portalPageSize: 20,
};

export type MigrationSettingsSecrets = {
  usernameSeal: string;
  passwordSeal: string;
  portalAddressId: string | null;
  portalAddressLabel: string | null;
  stayPeriodDays: number;
  arrivalReasonCode: string;
  applicantPersonCode: string;
  notificationLanguage: string;
};

export type MigrationSettingsPublic = {
  username: string;
  passwordSet: boolean;
  portalAddressId: string;
  portalAddressLabel: string;
  stayPeriodDays: number;
  arrivalReasonCode: string;
  applicantPersonCode: string;
  notificationLanguage: string;
};

const LANGUAGES = new Set(["1", "2", "3"]);

function clampInt(value: number | undefined, fallback: number, min: number, max: number): number {
  if (value == null || !Number.isFinite(value)) return fallback;
  const whole = Math.trunc(value);
  if (whole < min) return min;
  if (whole > max) return max;
  return whole;
}

type DeskPolicyInput = {
  pollIntervalMinutes?: number;
  registrationDeadlineDays?: number;
  registrationDeadlineKind?: string;
  portalPageSize?: number;
};

/** Art. 21.2 default is 15 calendar days. A hotel can switch to working days. */
export function normalizeDeskPolicy(
  input: DeskPolicyInput | undefined,
  previous?: DeskPolicyInput | null,
): MigrationDeskPolicy {
  const base = { ...DEFAULT_DESK_POLICY, ...previous };
  const size = input?.portalPageSize ?? base.portalPageSize;
  const pageSize = PORTAL_PAGE_SIZES.includes(size as PortalPageSize)
    ? (size as PortalPageSize)
    : DEFAULT_DESK_POLICY.portalPageSize;
  const kind = input?.registrationDeadlineKind ?? base.registrationDeadlineKind;
  return {
    pollIntervalMinutes: clampInt(input?.pollIntervalMinutes ?? base.pollIntervalMinutes, 15, 5, 240),
    registrationDeadlineDays: clampInt(
      input?.registrationDeadlineDays ?? base.registrationDeadlineDays,
      15,
      1,
      90,
    ),
    registrationDeadlineKind: kind === "WORKING" ? "WORKING" : "CALENDAR",
    portalPageSize: pageSize,
  };
}

export function migrationSettingsBox(keyMaterial: string): GmsSecretBox {
  return createGmsSecretBox(keyMaterial);
}

export function sealMigrationSettings(
  input: MigrationSettingsInput,
  previous: { passwordSeal: string } | null,
  box: GmsSecretBox,
): MigrationSettingsSecrets {
  const username = input.username.trim();
  if (!username) {
    throw new Error("MIGRATION_USERNAME_REQUIRED");
  }
  const password = (input.password ?? "").trim();
  const passwordSeal = password ? box.seal(password) : previous?.passwordSeal ?? "";
  if (!passwordSeal) {
    throw new Error("MIGRATION_PASSWORD_REQUIRED");
  }
  const language = LANGUAGES.has(input.notificationLanguage) ? input.notificationLanguage : "1";
  const stay = Number.isFinite(input.stayPeriodDays) ? Math.trunc(input.stayPeriodDays) : 90;
  return {
    usernameSeal: box.seal(username),
    passwordSeal,
    portalAddressId: input.portalAddressId.trim(),
    portalAddressLabel: input.portalAddressLabel.trim(),
    stayPeriodDays: stay > 0 && stay <= 365 ? stay : 90,
    arrivalReasonCode: input.arrivalReasonCode.trim() || "9",
    applicantPersonCode: input.applicantPersonCode.trim() || "2",
    notificationLanguage: language,
  };
}

/** Password never leaves the server. */
export function publicMigrationSettings(
  row: MigrationSettingsSecrets,
  box: GmsSecretBox,
): MigrationSettingsPublic {
  return {
    username: box.open(row.usernameSeal),
    passwordSet: row.passwordSeal.length > 0,
    portalAddressId: row.portalAddressId ?? "",
    portalAddressLabel: row.portalAddressLabel ?? "",
    stayPeriodDays: row.stayPeriodDays,
    arrivalReasonCode: row.arrivalReasonCode,
    applicantPersonCode: row.applicantPersonCode,
    notificationLanguage: row.notificationLanguage,
  };
}

export function openMigrationCredentials(
  row: MigrationSettingsSecrets,
  box: GmsSecretBox,
): { username: string; password: string } {
  return {
    username: box.open(row.usernameSeal),
    password: box.open(row.passwordSeal),
  };
}
