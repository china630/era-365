import { timingSafeEqual } from "node:crypto";
import { getSecret } from "@era/satellite-kit/secrets";

let legacyWebhookWarned = false;

/**
 * PMS → F&B reservation lifecycle (`POST /api/webhooks/pms/reservation-lifecycle`).
 *
 * Auth secret is **FNB_POS_WEBHOOK_SECRET** only. `POS_BRIDGE_SECRET` is for
 * folio/room-charge bridge APIs (`X-Pos-Bridge-Secret`) — a separate contract;
 * prod must not mix them (hotel sender uses FNB_POS_WEBHOOK_SECRET + this header).
 */
export function resolveFnbPosWebhookSecret(): string | null {
  let current = "";
  try {
    current = getSecret("FNB_POS_WEBHOOK_SECRET").trim();
  } catch {
    current = "";
  }
  if (current) return current;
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

function timingSafeSecretEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Production with an empty secret is unauthorized. Other environments stay open for local stubs. */
export function reservationWebhookAuthorized(header: string | undefined): boolean {
  const expected = resolveFnbPosWebhookSecret();
  if (!expected) return process.env.NODE_ENV !== "production";
  if (header === undefined || header === "") return false;
  return timingSafeSecretEqual(header, expected);
}