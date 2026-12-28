import * as bcrypt from "bcrypt";
import { hashStaffPin, verifyStaffPin } from "@era/satellite-kit";

const BCRYPT_ROUNDS = 10;

/** Hash plain staff password: scrypt PIN for short codes, bcrypt for complex passwords. */
export async function hashStaffPlainPassword(plain: string): Promise<string> {
  const trimmed = plain.trim();
  if (!trimmed) throw new Error("Password required");
  if (trimmed.length < 8) {
    return hashStaffPin(trimmed);
  }
  return bcrypt.hash(trimmed, BCRYPT_ROUNDS);
}

/** Verify orchestrator or migrated satellite scrypt/bcrypt password hashes unchanged. */
export async function verifyStaffPasswordHash(
  password: string,
  storedHash: string,
): Promise<boolean> {
  if (!storedHash || storedHash === "sso:no-password") return false;
  if (storedHash.startsWith("$2")) {
    return bcrypt.compare(password, storedHash);
  }
  if (storedHash.includes(":")) {
    return verifyStaffPin(password, storedHash);
  }
  return false;
}