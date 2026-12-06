#!/usr/bin/env node
/**
 * Print PBKDF2-SHA256 kiosk PIN hash only (never echo the PIN).
 * Usage:
 *   echo -n 'PIN' | node scripts/make-pin-hash.mjs
 *   KIOSK_PIN='…' node scripts/make-pin-hash.mjs
 * Format: pbkdf2-sha256$<iter>$<saltHex>$<hashHex>
 */
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const ITER = 120_000;
const KEYLEN = 32;

function readPin() {
  const fromEnv = process.env.KIOSK_PIN?.trim();
  if (fromEnv) return fromEnv;
  if (!process.stdin.isTTY) {
    return readFileSync(0, "utf8").replace(/\r?\n$/, "");
  }
  console.error("Provide PIN via stdin or KIOSK_PIN env");
  process.exit(1);
}

const pin = readPin();
if (!pin || pin.length < 4) {
  console.error("PIN must be at least 4 characters");
  process.exit(1);
}
const salt = randomBytes(16);
const derived = pbkdf2Sync(pin, salt, ITER, KEYLEN, "sha256");
process.stdout.write(
  `pbkdf2-sha256$${ITER}$${salt.toString("hex")}$${derived.toString("hex")}\n`,
);
