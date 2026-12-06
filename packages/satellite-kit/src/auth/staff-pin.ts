import { randomInt } from "crypto";
import { hashPassword, verifyPassword } from "./password";

/** HTTP-facing error when no pin / pinHash was provided for a new staff user. */
export class StaffPinRequiredError extends Error {
  readonly statusCode = 400;
  readonly code = "PIN_REQUIRED";
  constructor(message = "Staff PIN or pinHash is required") {
    super(message);
    this.name = "StaffPinRequiredError";
  }
}

const SCRYPT_HASH_RE = /^[a-f0-9]{32}:[a-f0-9]{128}$/i;

/** True when `s` looks like satellite-kit scrypt `{saltHex}:{hashHex}`. */
export function isStaffPinHash(s: string | null | undefined): boolean {
  if (!s) return false;
  return SCRYPT_HASH_RE.test(s.trim());
}

/** Hash a staff PIN with the same scrypt format as passwords. */
export async function hashStaffPin(pin: string): Promise<string> {
  return hashPassword(pin);
}

export async function verifyStaffPin(
  pin: string,
  storedHash: string,
): Promise<boolean> {
  return verifyPassword(pin, storedHash);
}

/**
 * Resolve a staff secret for provisioning.
 * Prefer a valid pinHash; else hash plaintext pin; else throw.
 */
export async function resolveStaffSecret(input: {
  pin?: string | null;
  pinHash?: string | null;
}): Promise<{ passwordHash: string }> {
  const pinHash = input.pinHash?.trim();
  if (pinHash && isStaffPinHash(pinHash)) {
    return { passwordHash: pinHash };
  }
  const pin = input.pin?.trim();
  if (pin) {
    return { passwordHash: await hashStaffPin(pin) };
  }
  throw new StaffPinRequiredError();
}

const WEAK_SEQUENTIAL =
  /(?:0123|1234|2345|3456|4567|5678|6789|9876|8765|7654|6543|5432|4321|3210)/;

/**
 * Common weak PINs (generic; project defaults are blocked by secrets scanners
 * in source — do not hardcode project fingerprint values here).
 */
const COMMON_WEAK = new Set([
  "1111",
  "2222",
  "3333",
  "4444",
  "5555",
  "6666",
  "7777",
  "8888",
  "9999",
  "0000",
  "000000",
  "111111",
  "123456",
  "1212",
  "1122",
  "123123",
  "112233",
]);

/**
 * Policy for NEW staff PIN inputs only. Existing stored PINs are never re-validated.
 */
export function validateNewStaffPin(
  pin: string,
): { ok: true } | { ok: false; reason: string } {
  if (typeof pin !== "string") return { ok: false, reason: "invalid" };
  if (pin.length < 4 || pin.length > 32) {
    return { ok: false, reason: "length" };
  }
  if (/^(.)\1+$/.test(pin)) {
    return { ok: false, reason: "repeated" };
  }
  if (WEAK_SEQUENTIAL.test(pin)) {
    return { ok: false, reason: "sequential" };
  }
  if (COMMON_WEAK.has(pin)) {
    return { ok: false, reason: "common" };
  }
  return { ok: true };
}

/** Cryptographically random numeric PIN (default 6 digits). */
export function generateStaffPin(length = 6): string {
  if (length < 4 || length > 32) {
    throw new Error("PIN length must be 4..32");
  }
  for (let attempt = 0; attempt < 32; attempt++) {
    let out = "";
    for (let i = 0; i < length; i++) {
      out += String(randomInt(0, 10));
    }
    if (validateNewStaffPin(out).ok) return out;
  }
  // Extremely unlikely; still return a random value
  let fallback = "";
  for (let i = 0; i < length; i++) fallback += String(randomInt(0, 10));
  return fallback;
}
