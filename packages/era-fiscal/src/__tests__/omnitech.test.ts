import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { OmnitechFiscalDriver } from "../drivers/omnitech";

describe("omnitech live mode", () => {
  const prev = process.env.ERA_FISCAL_LIVE;
  const prevUrl = process.env.ERA_FISCAL_OMNITECH_URL;

  beforeEach(() => {
    delete process.env.ERA_FISCAL_OMNITECH_URL;
  });

  afterEach(() => {
    if (prev === undefined) delete process.env.ERA_FISCAL_LIVE;
    else process.env.ERA_FISCAL_LIVE = prev;
    if (prevUrl === undefined) delete process.env.ERA_FISCAL_OMNITECH_URL;
    else process.env.ERA_FISCAL_OMNITECH_URL = prevUrl;
  });

  it("throws in live mode when the endpoint is missing", async () => {
    process.env.ERA_FISCAL_LIVE = "true";
    const driver = new OmnitechFiscalDriver();
    await assert.rejects(
      () =>
        driver.fiscalize({
          documentRef: "pay-1",
          amount: 12,
          paymentMethod: "CASH",
        }),
      /ERA_FISCAL_LIVE=true/,
    );
  });

  it("still stubs a receipt when live mode is off and no endpoint is set", async () => {
    delete process.env.ERA_FISCAL_LIVE;
    const driver = new OmnitechFiscalDriver();
    const receipt = await driver.fiscalize({
      documentRef: "pay-2",
      amount: 12,
      paymentMethod: "CASH",
    });
    assert.match(receipt.receiptId, /^OMNI-/);
    assert.equal(receipt.driver, "omnitech-stub");
  });
});
