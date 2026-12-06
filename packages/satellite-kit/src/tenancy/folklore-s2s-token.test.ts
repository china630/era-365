import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isFolkloreS2sToken } from "./folklore-s2s-token";

describe("isFolkloreS2sToken", () => {
  it("treats empty and compose defaults as folklore", () => {
    assert.equal(isFolkloreS2sToken(""), true);
    assert.equal(isFolkloreS2sToken(undefined), true);
    assert.equal(isFolkloreS2sToken("dev-satellite-event-token"), true);
    assert.equal(isFolkloreS2sToken("dev-control-plane-token"), true);
    assert.equal(isFolkloreS2sToken("change-me-satellite-event-token_!@"), true);
    assert.equal(isFolkloreS2sToken("CHANGE_ME_unit"), true);
    assert.equal(isFolkloreS2sToken("change_me_unit"), true);
  });

  it("accepts a real secret", () => {
    assert.equal(isFolkloreS2sToken("prod-event-secret-min-16"), false);
  });
});
