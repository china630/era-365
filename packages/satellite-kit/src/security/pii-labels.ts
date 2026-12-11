import { personPhoneDedupDigits } from "../phone/normalize-person-phone";

export type PersonIdentifierTypeKey =
  | "AZ_FIN"
  | "PASSPORT"
  | "RESIDENCE_PERMIT"
  | "NATIONAL_ID"
  | "ERA_SURROGATE";

export function normalizeVoen(value: string): string {
  return value.replace(/\D/g, "");
}

export function normalizeFin(value: string): string {
  return value.trim().toUpperCase();
}

export function normalizePassport(value: string): string {
  return value.trim().toUpperCase();
}

export function voenBlindLabel(value: string): string {
  return `voen:${normalizeVoen(value)}`;
}

export function finBlindLabel(value: string): string {
  return `fin:${normalizeFin(value)}`;
}

export function passportBlindLabel(value: string): string {
  return `passport:${normalizePassport(value)}`;
}

export function normalizeIdentifierValue(type: PersonIdentifierTypeKey, value: string): string {
  const trimmed = value.trim();
  if (type === "AZ_FIN") return trimmed.toUpperCase();
  if (type === "PASSPORT" || type === "RESIDENCE_PERMIT" || type === "NATIONAL_ID") {
    return trimmed.toUpperCase().replace(/\s+/g, "");
  }
  return trimmed;
}

export function normalizeCountryCode(country?: string | null): string {
  const c = (country ?? "AZ").trim().toUpperCase();
  return c.length === 2 ? c : c.slice(0, 2) || "AZ";
}

export function identifierBlindLabel(
  type: PersonIdentifierTypeKey,
  issuingCountry: string | null | undefined,
  value: string,
): string {
  const country = normalizeCountryCode(issuingCountry);
  const normalized = normalizeIdentifierValue(type, value);
  return `id:${type}:${country}:${normalized}`;
}

/** Labels that a phone lookup should try. Write path uses the first (nationality-aware) label. */
export function phoneBlindLabels(
  raw: string,
  nationalityIso?: string | null,
): string[] {
  const labels = new Set<string>();
  const push = (digits: string) => {
    if (digits) labels.add(`phone:${digits}`);
  };
  push(personPhoneDedupDigits({ raw, nationalityIso }));
  if (nationalityIso?.trim().toUpperCase() !== "AZ") {
    push(personPhoneDedupDigits({ raw, nationalityIso: "AZ" }));
  }
  const digits = raw.replace(/\D/g, "");
  if (digits.length >= 9) push(digits.slice(-9));
  else push(digits);
  return [...labels];
}

export function phoneBlindLabel(raw: string, nationalityIso?: string | null): string {
  return phoneBlindLabels(raw, nationalityIso)[0] ?? "phone:";
}
