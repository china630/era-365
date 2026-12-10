/** POS bridge HMAC. Production does not borrow CLINIC_BRIDGE_SECRET. */
export function readPosBridgeSecret(): string {
  const own = process.env.POS_BRIDGE_SECRET?.trim() ?? "";
  if ((process.env.NODE_ENV ?? "").trim().toLowerCase() === "production") {
    if (!own) throw new Error("POS_BRIDGE_SECRET is required in production");
    return own;
  }
  return own || process.env.CLINIC_BRIDGE_SECRET?.trim() || "";
}
