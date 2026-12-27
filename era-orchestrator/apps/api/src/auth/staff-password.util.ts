import * as bcrypt from "bcrypt";
import { verifyStaffPin } from "@era/satellite-kit/auth/staff-pin";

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