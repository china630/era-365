import { prisma } from "@/lib/prisma";
import { getHotelProfile } from "@/lib/services/hotel.service";
import { permissionsJsonWithDefaultMrz } from "@/lib/mrz/mrz-role-grant";
import { MRZ_DEFAULT_GRANT_ROLES } from "@/lib/mrz/scan-access";

export interface MrzScanSettings {
  /** Org opt-in. Does not replace the paid `hotel_passport_scan` module. */
  enabled: boolean;
}

/**
 * Passport OCR is Tesseract.js in the browser. There is no external OCR
 * provider and no secret to store.
 */
export const DEFAULT_MRZ_SCAN_SETTINGS: MrzScanSettings = {
  enabled: false,
};

export function readIntegrationSettingsObject(
  json: string | null | undefined,
): Record<string, unknown> {
  if (!json) return {};
  try {
    const parsed = JSON.parse(json) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return { ...(parsed as Record<string, unknown>) };
    }
  } catch {
    return {};
  }
  return {};
}

export function mrzSettingsFromJson(json: string | null | undefined): MrzScanSettings {
  const mrz = readIntegrationSettingsObject(json).mrz;
  if (!mrz || typeof mrz !== "object" || Array.isArray(mrz)) {
    return { ...DEFAULT_MRZ_SCAN_SETTINGS };
  }
  return { enabled: (mrz as { enabled?: unknown }).enabled === true };
}

export function integrationJsonWithPatch(
  json: string | null | undefined,
  patch: { outbound?: unknown; mrz?: MrzScanSettings },
): string {
  const existing = readIntegrationSettingsObject(json);
  return JSON.stringify({
    ...existing,
    ...(patch.outbound !== undefined ? { outbound: patch.outbound } : {}),
    ...(patch.mrz !== undefined ? { mrz: { enabled: patch.mrz.enabled === true } } : {}),
  });
}

async function writeIntegrationJson(patch: {
  outbound?: unknown;
  mrz?: MrzScanSettings;
}): Promise<void> {
  const profile = await getHotelProfile();
  if (!profile) throw new Error("Hotel profile not configured");
  await prisma.hotelProfile.update({
    where: { id: profile.id },
    data: {
      integrationSettingsJson: integrationJsonWithPatch(profile.integrationSettingsJson, patch),
    },
  });
}

export async function getMrzScanSettings(): Promise<MrzScanSettings> {
  const profile = await getHotelProfile();
  return mrzSettingsFromJson(profile?.integrationSettingsJson);
}

export async function saveMrzScanSettings(mrz: MrzScanSettings): Promise<void> {
  await writeIntegrationJson({ mrz });
}

/** Hotel_Admin and Receptionist gain `api:guests.mrz` if they do not have it. */
export async function grantDefaultMrzScanRoles(organizationId: string): Promise<void> {
  const orgId = organizationId.trim();
  if (!orgId) return;
  const roles = await prisma.role.findMany({
    where: { organizationId: orgId, code: { in: [...MRZ_DEFAULT_GRANT_ROLES] } },
    select: { id: true, code: true, permissionsJson: true },
  });
  for (const role of roles) {
    const next = permissionsJsonWithDefaultMrz(role.code, role.permissionsJson);
    if (!next || next === role.permissionsJson) continue;
    await prisma.role.update({
      where: { id: role.id },
      data: { permissionsJson: next },
    });
  }
}
