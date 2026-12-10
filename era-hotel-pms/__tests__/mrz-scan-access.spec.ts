import { PERMISSIONS, ROLE_CODES, permissionsForRole, serializePermissions } from "@/lib/auth/permissions";
import { permissionsJsonWithDefaultMrz } from "@/lib/mrz/mrz-role-grant";
import { decideMrzScan, mrzScanButtonState } from "@/lib/mrz/scan-access";
import { integrationJsonWithPatch, mrzSettingsFromJson } from "@/lib/integration/mrz-settings";

describe("mrz scan access", () => {
  it("gives passport scan to Hotel_Admin and Receptionist templates only among front office defaults", () => {
    expect(permissionsForRole(ROLE_CODES.HOTEL_ADMIN)).toContain(PERMISSIONS.GUESTS_MRZ);
    expect(permissionsForRole(ROLE_CODES.RECEPTIONIST)).toContain(PERMISSIONS.GUESTS_MRZ);
    expect(permissionsForRole(ROLE_CODES.MANAGER)).not.toContain(PERMISSIONS.GUESTS_MRZ);
    expect(permissionsForRole(ROLE_CODES.HOUSEKEEPER)).not.toContain(PERMISSIONS.GUESTS_MRZ);
  });

  it("requires the paid module for super-admin and the org setting for staff", () => {
    expect(
      decideMrzScan({
        isPlatformSuperAdmin: true,
        hasPermission: true,
        settingEnabled: false,
        moduleActive: true,
      }),
    ).toEqual({ ok: true });
    expect(
      decideMrzScan({
        isPlatformSuperAdmin: true,
        hasPermission: true,
        settingEnabled: true,
        moduleActive: false,
      }).ok,
    ).toBe(false);
    expect(
      decideMrzScan({
        isPlatformSuperAdmin: false,
        hasPermission: true,
        settingEnabled: false,
        moduleActive: true,
      }),
    ).toEqual({ ok: false, reason: "setting_off" });
    expect(
      decideMrzScan({
        isPlatformSuperAdmin: false,
        hasPermission: true,
        settingEnabled: true,
        moduleActive: true,
      }),
    ).toEqual({ ok: true });
    expect(
      mrzScanButtonState({
        isPlatformSuperAdmin: false,
        hasPermission: false,
        settingEnabled: true,
        moduleActive: true,
      }),
    ).toEqual({ state: "hidden" });
    expect(
      mrzScanButtonState({
        isPlatformSuperAdmin: false,
        hasPermission: true,
        settingEnabled: true,
        moduleActive: false,
      }),
    ).toEqual({ state: "disabled", reason: "module" });
  });

  it("adds the grant to Hotel_Admin and Receptionist without touching other roles", () => {
    const receptionist = serializePermissions([PERMISSIONS.GUESTS_READ]);
    const next = permissionsJsonWithDefaultMrz(ROLE_CODES.RECEPTIONIST, receptionist);
    expect(JSON.parse(next!)).toContain(PERMISSIONS.GUESTS_MRZ);
    expect(JSON.parse(next!)).toContain(PERMISSIONS.GUESTS_READ);
    expect(permissionsJsonWithDefaultMrz(ROLE_CODES.RECEPTIONIST, next)).toBeNull();
    expect(
      permissionsJsonWithDefaultMrz(ROLE_CODES.HOUSEKEEPER, serializePermissions([PERMISSIONS.ROOMS_STATUS])),
    ).toBeNull();
  });

  it("keeps outbound settings when the MRZ flag is stored beside them", () => {
    const stored = integrationJsonWithPatch(null, {
      outbound: { enabled: true, urls: { default: "https://example.invalid" } },
    });
    const withMrz = integrationJsonWithPatch(stored, { mrz: { enabled: true } });
    const parsed = JSON.parse(withMrz) as { outbound: { enabled: boolean }; mrz: { enabled: boolean } };
    expect(parsed.outbound.enabled).toBe(true);
    expect(parsed.mrz.enabled).toBe(true);
    expect(mrzSettingsFromJson(withMrz).enabled).toBe(true);
    const outboundAgain = integrationJsonWithPatch(withMrz, { outbound: { enabled: false } });
    expect(mrzSettingsFromJson(outboundAgain).enabled).toBe(true);
  });
});
