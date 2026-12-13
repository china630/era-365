import { createGmsSecretBox, type GmsSecretBox } from "@/lib/compliance/gms-otp";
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
