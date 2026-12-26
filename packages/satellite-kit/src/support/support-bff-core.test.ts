import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  resolveSupportSatelliteKeyFromEnv,
  resolveSupportStaffProxyPath,
} from "./support-bff-core";

describe("support BFF path policy", () => {
  it("allows staff conversation routes only", () => {
    assert.equal(
      resolveSupportStaffProxyPath(["v1", "support", "conversations"]),
      "/v1/support/conversations",
    );
    assert.equal(
      resolveSupportStaffProxyPath(["v1", "support", "conversations", "id", "messages"]),
      "/v1/support/conversations/id/messages",
    );
  });

  it("rejects admin and webhook paths", () => {
    assert.equal(resolveSupportStaffProxyPath(["v1", "support", "admin", "items"]), null);
    assert.equal(resolveSupportStaffProxyPath(["v1", "support", "webhooks", "telegram"]), null);
    assert.equal(resolveSupportStaffProxyPath(["v1", "support", "..", "admin"]), null);
  });
});

describe("support satellite key env", () => {
  it("reads ERA_SATELLITE_KEY", () => {
    const prev = process.env.ERA_SATELLITE_KEY;
    process.env.ERA_SATELLITE_KEY = "industry_crm";
    assert.equal(resolveSupportSatelliteKeyFromEnv(), "industry_crm");
    if (prev === undefined) delete process.env.ERA_SATELLITE_KEY;
    else process.env.ERA_SATELLITE_KEY = prev;
  });
});