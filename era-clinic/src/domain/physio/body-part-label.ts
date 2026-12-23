/** Coarse body-part codes (contraindication / procedure type). UI language only. */

const BODY_PART_LABEL: Record<"en" | "az" | "ru", Record<string, string>> = {
  en: {
    HEAD: "Head",
    NECK: "Neck",
    CHEST: "Chest",
    BACK: "Back",
    ABDOMEN: "Abdomen",
    ARM_LEFT: "Left arm",
    ARM_RIGHT: "Right arm",
    LEG_LEFT: "Left leg",
    LEG_RIGHT: "Right leg",
    FULL_BODY: "Full body",
  },
  az: {
    HEAD: "Baş",
    NECK: "Boyun",
    CHEST: "Sinə",
    BACK: "Arxa",
    ABDOMEN: "Qarın",
    ARM_LEFT: "Sol qol",
    ARM_RIGHT: "Sağ qol",
    LEG_LEFT: "Sol ayaq",
    LEG_RIGHT: "Sağ ayaq",
    FULL_BODY: "Bütün bədən",
  },
  ru: {
    HEAD: "Голова",
    NECK: "Шея",
    CHEST: "Грудь",
    BACK: "Спина",
    ABDOMEN: "Живот",
    ARM_LEFT: "Левая рука",
    ARM_RIGHT: "Правая рука",
    LEG_LEFT: "Левая нога",
    LEG_RIGHT: "Правая нога",
    FULL_BODY: "Всё тело",
  },
};

export function uiLang(locale?: string): "en" | "az" | "ru" {
  const raw = (locale ?? "az").toLowerCase();
  if (raw.startsWith("ru")) return "ru";
  if (raw.startsWith("en")) return "en";
  return "az";
}

export function formatCoarseBodyPartLabel(
  locale: string | undefined,
  code: string | null | undefined,
): string | null {
  const trimmed = code?.trim();
  if (!trimmed) return null;
  const key = trimmed.toUpperCase();
  const lang = uiLang(locale);
  return BODY_PART_LABEL[lang][key] ?? BODY_PART_LABEL.en[key] ?? null;
}