import { getFnbSetting, type FnbSettingContext } from "@/lib/fnb-settings";
import type { StaffAuthMode } from "@/lib/staff-auth-mode-shared";

export type { StaffAuthMode } from "@/lib/staff-auth-mode-shared";
export { isCardAndPinMode } from "@/lib/staff-auth-mode-shared";

export async function resolveStaffAuthMode(ctx: FnbSettingContext): Promise<StaffAuthMode> {
  return getFnbSetting("staff.authMode", ctx);
}