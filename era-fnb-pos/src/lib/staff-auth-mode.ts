import { getFnbSetting, type FnbSettingContext } from "@/lib/fnb-settings";

export type StaffAuthMode = "card_or_pin" | "card_and_pin";

export async function resolveStaffAuthMode(ctx: FnbSettingContext): Promise<StaffAuthMode> {
  return getFnbSetting("staff.authMode", ctx);
}

export function isCardAndPinMode(mode: StaffAuthMode): boolean {
  return mode === "card_and_pin";
}