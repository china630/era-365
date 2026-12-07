import { reservationWebhookAuthorized } from "../nest/native/fnb-webhook-secret";

describe("reservation webhook secret", () => {
  const prevCurrent = process.env.FNB_POS_WEBHOOK_SECRET;
  const prevLegacy = process.env.FB_POS_WEBHOOK_SECRET;
  const prevNode = process.env.NODE_ENV;

  afterEach(() => {
    restore("FNB_POS_WEBHOOK_SECRET", prevCurrent);
    restore("FB_POS_WEBHOOK_SECRET", prevLegacy);
    restore("NODE_ENV", prevNode);
  });

  it("accepts FNB_POS_WEBHOOK_SECRET and rejects a mismatch", () => {
    process.env.NODE_ENV = "production";
    process.env.FNB_POS_WEBHOOK_SECRET = "fnb-webhook-test-secret"; // secrets-scan:allow test fixture FNB_POS_WEBHOOK_SECRET
    delete process.env.FB_POS_WEBHOOK_SECRET;
    expect(reservationWebhookAuthorized("fnb-webhook-test-secret")).toBe(true);
    expect(reservationWebhookAuthorized("other")).toBe(false);
    expect(reservationWebhookAuthorized(undefined)).toBe(false);
  });

  it("reads FB_POS_WEBHOOK_SECRET only when the current name is empty", () => {
    process.env.NODE_ENV = "production";
    delete process.env.FNB_POS_WEBHOOK_SECRET;
    process.env.FB_POS_WEBHOOK_SECRET = "legacy-webhook-test-secret"; // secrets-scan:allow test fixture FB_POS_WEBHOOK_SECRET
    expect(reservationWebhookAuthorized("legacy-webhook-test-secret")).toBe(true);
    expect(reservationWebhookAuthorized("fnb-webhook-test-secret")).toBe(false);
  });

  it("fails closed in production when both names are empty", () => {
    process.env.NODE_ENV = "production";
    delete process.env.FNB_POS_WEBHOOK_SECRET;
    delete process.env.FB_POS_WEBHOOK_SECRET;
    expect(reservationWebhookAuthorized(undefined)).toBe(false);
    process.env.NODE_ENV = "test";
    expect(reservationWebhookAuthorized(undefined)).toBe(true);
  });
});

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
