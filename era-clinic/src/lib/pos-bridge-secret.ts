/** POS bridge HMAC. Production does not borrow CLINIC_BRIDGE_SECRET. */
import { getSecret } from "@era/satellite-kit/secrets";
export function readPosBridgeSecret(): string {
  const own = getSecret("POS_BRIDGE_SECRET").trim();
  if ((process.env.NODE_ENV ?? "").trim().toLowerCase() === "production") {
    if (!own) throw new Error("POS_BRIDGE_SECRET is required in production");
    return own;
  }
  return own || getSecret("CLINIC_BRIDGE_SECRET").trim();
}
