import { replaceManagedSecretsSnapshot, resetManagedSecretsForTests } from "@era/satellite-kit/secrets";
import { reservationWebhookAuthorized } from "../nest/native/fnb-webhook-secret";

describe("reservation webhook secret", () => {
  const prevCurrent = process.env.FNB_POS_WEBHOOK_SECRET;
  const prevLegacy = process.env.FB_POS_WEBHOOK_SECRET;
  const prevNode = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = "test";
    resetManagedSecretsForTests();
    restore("FNB_POS_WEBHOOK_SECRET", prevCurrent);
    restore("FB_POS_WEBHOOK_SECRET", prevLegacy);
    restore("NODE_ENV", prevNode);
  });

  it("accepts the managed secret and rejects a mismatch", () => {
    process.env.NODE_ENV = "test";
    replaceManagedSecretsSnapshot(
      new Map([
        [
          "FNB_POS_WEBHOOK_SECRET",
          {
            value: "fnb-webhook-test-secret",
            previous: null,
            previousValidUntilMs: null,
            rotatedAt: null,
          },
        ],
      ]),
    );
    delete process.env.FNB_POS_WEBHOOK_SECRET;
    delete process.env.FB_POS_WEBHOOK_SECRET;
    process.env.NODE_ENV = "production";
    expect(reservationWebhookAuthorized("fnb-webhook-test-secret")).toBe(true);
    expect(reservationWebhookAuthorized("other")).toBe(false);
    expect(reservationWebhookAuthorized(undefined)).toBe(false);
  });

  it("reads FB_POS_WEBHOOK_SECRET only outside production when the current name is empty", () => {
    process.env.NODE_ENV = "test";
    delete process.env.FNB_POS_WEBHOOK_SECRET;
    process.env.FB_POS_WEBHOOK_SECRET = "legacy-webhook-test-secret"; // secrets-scan:allow test fixture FB_POS_WEBHOOK_SECRET
    expect(reservationWebhookAuthorized("legacy-webhook-test-secret")).toBe(true);
    expect(reservationWebhookAuthorized("fnb-webhook-test-secret")).toBe(false);
    process.env.NODE_ENV = "production";
    expect(reservationWebhookAuthorized("legacy-webhook-test-secret")).toBe(false);
  });

  it("accepts POS_BRIDGE_SECRET when FNB_POS_WEBHOOK_SECRET is unset", () => {
    process.env.NODE_ENV = "test";
    replaceManagedSecretsSnapshot(
      new Map([
        [
          "POS_BRIDGE_SECRET",
          {
            value: "bridge-shared-secret",
            previous: null,
            previousValidUntilMs: null,
            rotatedAt: null,
          },
        ],
      ]),
    );
    delete process.env.FNB_POS_WEBHOOK_SECRET;
    delete process.env.FB_POS_WEBHOOK_SECRET;
    process.env.NODE_ENV = "production";
    expect(reservationWebhookAuthorized("bridge-shared-secret")).toBe(true);
  });

  it("fails closed in production when the snapshot and env are empty", () => {
    process.env.NODE_ENV = "production";
    process.env.FNB_POS_WEBHOOK_SECRET = "env-must-not-win";
    delete process.env.FB_POS_WEBHOOK_SECRET;
    expect(reservationWebhookAuthorized("env-must-not-win")).toBe(false);
    expect(reservationWebhookAuthorized(undefined)).toBe(false);
    process.env.NODE_ENV = "test";
    resetManagedSecretsForTests();
    replaceManagedSecretsSnapshot(new Map());
    delete process.env.FNB_POS_WEBHOOK_SECRET;
    delete process.env.FB_POS_WEBHOOK_SECRET;
    delete process.env.POS_BRIDGE_SECRET;
    expect(reservationWebhookAuthorized(undefined)).toBe(true);
  });
});

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}
