import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { describe, it } from "node:test";
import {
  StaffPinRequiredError,
  generateStaffPin,
  hashStaffPin,
  isStaffPinHash,
  resolveStaffSecret,
  validateNewStaffPin,
  verifyStaffPin,
} from "./staff-pin";

describe("staff-pin", () => {
  it("isStaffPinHash accepts scrypt salt:hex shape", () => {
    const salt = "a".repeat(32);
    const hash = "b".repeat(128);
    assert.equal(isStaffPinHash(`${salt}:${hash}`), true);
    assert.equal(isStaffPinHash("not-a-hash"), false);
    assert.equal(isStaffPinHash(""), false);
    assert.equal(isStaffPinHash(null), false);
  });

  it("hashStaffPin + verifyStaffPin round-trip", async () => {
    const pin = generateStaffPin(6);
    const hashed = await hashStaffPin(pin);
    assert.equal(isStaffPinHash(hashed), true);
    assert.equal(await verifyStaffPin(pin, hashed), true);
    assert.equal(await verifyStaffPin(`${pin}x`, hashed), false);
  });

  it("resolveStaffSecret prefers pinHash over pin", async () => {
    const pin = generateStaffPin(6);
    const pinHash = await hashStaffPin(pin);
    const otherPin = String(randomInt(0, 10000)).padStart(4, "0");
    const fromHash = await resolveStaffSecret({ pin: otherPin, pinHash });
    assert.equal(fromHash.passwordHash, pinHash);

    const fromPin = await resolveStaffSecret({ pin });
    assert.equal(isStaffPinHash(fromPin.passwordHash), true);
    assert.equal(await verifyStaffPin(pin, fromPin.passwordHash), true);
  });

  it("resolveStaffSecret throws StaffPinRequiredError when empty", async () => {
    await assert.rejects(
      () => resolveStaffSecret({}),
      (err: unknown) =>
        err instanceof StaffPinRequiredError && err.code === "PIN_REQUIRED",
    );
  });

  it("validateNewStaffPin rejects weak patterns", () => {
    assert.equal(validateNewStaffPin("12").ok, false);
    assert.equal(validateNewStaffPin("1111").ok, false);
    assert.equal(validateNewStaffPin("1234").ok, false);
    assert.equal(validateNewStaffPin("0000").ok, false);
    const okPin = generateStaffPin(6);
    assert.equal(validateNewStaffPin(okPin).ok, true);
  });

  it("generateStaffPin returns digits of requested length", () => {
    const pin = generateStaffPin(6);
    assert.match(pin, /^\d{6}$/);
    assert.equal(validateNewStaffPin(pin).ok, true);
  });
});
