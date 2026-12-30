import { getSecret } from "@era/satellite-kit/secrets";

let legacyWebhookWarned = false;

/**
 * Current name is the managed secret FNB_POS_WEBHOOK_SECRET.
 * FB_POS_WEBHOOK_SECRET is a deprecated fallback outside production.
 */
function resolvePosBridgeSecret(): string | null {
  try {
    const bridge = getSecret("POS_BRIDGE_SECRET").trim();
    return bridge || null;
  } catch {
    return null;
  }
}

export function resolveFnbPosWebhookSecret(): string | null {
  let current = "";
  try {
    current = getSecret("FNB_POS_WEBHOOK_SECRET").trim();
  } catch {
    current = "";
  }
  if (current) return current;
  const bridge = resolvePosBridgeSecret();
  if (bridge) return bridge;
  if (process.env.NODE_ENV === "production") return null;
  const legacy = process.env.FB_POS_WEBHOOK_SECRET?.trim();
  if (legacy) {
    if (!legacyWebhookWarned) {
      legacyWebhookWarned = true;
      // eslint-disable-next-line no-console
      console.warn(
        "[fnb-pos] FB_POS_WEBHOOK_SECRET is deprecated; set FNB_POS_WEBHOOK_SECRET",
      );
    }
    return legacy;
  }
  return null;
}

/** Production with an empty secret is unauthorized. Other environments stay open for local stubs. */
export function reservationWebhookAuthorized(header: string | undefined): boolean {
  const expected = resolveFnbPosWebhookSecret();
  if (!expected) return process.env.NODE_ENV !== "production";
  return header === expected;
}
