let legacyWebhookWarned = false;

/** Current name is FNB_POS_WEBHOOK_SECRET. FB_POS_WEBHOOK_SECRET is a deprecated fallback. */
export function resolveFnbPosWebhookSecret(): string | null {
  const current = process.env.FNB_POS_WEBHOOK_SECRET?.trim();
  if (current) return current;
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
