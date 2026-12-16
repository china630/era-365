import { isValidAzFin } from '@/lib/person-documents';

/** Kazakhstan IIN: 12 digits, 11th-mod check (second weight row when the first remainder is 10). */
export function isValidKzIin(value: string): boolean {
  if (!/^\d{12}$/.test(value)) return false;
  const digits = value.split('').map((ch) => Number(ch));
  const weightsA = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const weightsB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2];
  const checksum = (weights: number[]) =>
    weights.reduce((sum, weight, index) => sum + weight * digits[index]!, 0) % 11;
  let mod = checksum(weightsA);
  if (mod === 10) mod = checksum(weightsB);
  if (mod === 10) return false;
  return mod === digits[11];
}

/** Turkey TCKN: 11 digits, first digit not zero, two check digits. */
export function isValidTrTckn(value: string): boolean {
  if (!/^[1-9]\d{10}$/.test(value)) return false;
  const digits = value.split('').map((ch) => Number(ch));
  const odd = digits[0]! + digits[2]! + digits[4]! + digits[6]! + digits[8]!;
  const even = digits[1]! + digits[3]! + digits[5]! + digits[7]!;
  const tenth = ((odd * 7 - even) % 10 + 10) % 10;
  if (tenth !== digits[9]) return false;
  const eleventh = digits.slice(0, 10).reduce((sum, n) => sum + n, 0) % 10;
  return eleventh === digits[10];
}

/**
 * Uzbekistan PINFL: 14 digits. Check digit is mod 10 of the 7-3-1 weights
 * on the first 13 digits (the checker used by public PINFL validators).
 */
export function isValidUzPinfl(value: string): boolean {
  if (!/^\d{14}$/.test(value)) return false;
  const weights = [7, 3, 1, 7, 3, 1, 7, 3, 1, 7, 3, 1, 7];
  const digits = value.split('').map((ch) => Number(ch));
  const sum = weights.reduce((acc, weight, index) => acc + weight * digits[index]!, 0);
  return sum % 10 === digits[13];
}

/** Georgia personal number: 11 digits. */
export function isValidGePersonalNumber(value: string): boolean {
  return /^\d{11}$/.test(value);
}

const ALPHA3: Record<string, 'AZ' | 'KZ' | 'UZ' | 'TR' | 'GE'> = {
  AZ: 'AZ',
  AZE: 'AZ',
  KZ: 'KZ',
  KAZ: 'KZ',
  UZ: 'UZ',
  UZB: 'UZ',
  TR: 'TR',
  TUR: 'TR',
  GE: 'GE',
  GEO: 'GE',
};

/** OCR often reads trailing `<` filler as a run of K, C, or L. */
function softenTrailingFillers(raw: string): string {
  return raw.toUpperCase().replace(/([KCL])\1{2,}$/g, (run) => '<'.repeat(run.length));
}

/**
 * Personal number / FIN from one MRZ optional field.
 * Only AZ, KZ, UZ, TR, and GE optional data becomes a personal number.
 * Any other country, including ICAO specimens, stays empty so it cannot be
 * written into `nationalIdFin`.
 */
export function personalNumberFromMrzField(
  raw: string,
  nationality: string,
  issuer: string,
): string {
  const cleaned = softenTrailingFillers(raw).replace(/</g, '').replace(/\s+/g, '');
  if (!cleaned || !/^[A-Z0-9]+$/.test(cleaned)) return '';
  const country = ALPHA3[(nationality || issuer).toUpperCase()] ?? ALPHA3[issuer.toUpperCase()];
  if (country === 'AZ') return isValidAzFin(cleaned) ? cleaned.toUpperCase() : '';
  if (country === 'KZ') return isValidKzIin(cleaned) ? cleaned : '';
  if (country === 'UZ') return isValidUzPinfl(cleaned) ? cleaned : '';
  if (country === 'TR') return isValidTrTckn(cleaned) ? cleaned : '';
  if (country === 'GE') return isValidGePersonalNumber(cleaned) ? cleaned : '';
  return '';
}

export function personalNumberFromFields(
  primary: string,
  secondary: string,
  nationality: string,
  issuer: string,
): string {
  return (
    personalNumberFromMrzField(primary, nationality, issuer) ||
    personalNumberFromMrzField(secondary, nationality, issuer)
  );
}
