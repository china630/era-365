/** Client-safe staff sign-in mode helpers (no Prisma / FnbSetting imports). */

export type StaffAuthMode = "card_or_pin" | "card_and_pin";

export function isCardAndPinMode(mode: StaffAuthMode): boolean {
  return mode === "card_and_pin";
}