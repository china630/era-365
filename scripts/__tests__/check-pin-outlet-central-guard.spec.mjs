import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = join(import.meta.dirname, "..", "..");
const bridge = readFileSync(join(root, "era-fnb-pos/nest/bridge.ts"), "utf8");
const guard = readFileSync(join(root, "era-fnb-pos/src/lib/pin-outlet-data-guard.ts"), "utf8");

test("enterFnbStaff applies central PIN outlet guard", () => {
  assert.match(bridge, /guardPinOutletDataForRequest/);
  assert.match(bridge, /session\.pin === true/);
});

test("PIN guard covers ticket and outlet data routes", () => {
  assert.match(guard, /\/api\/tickets/);
  assert.match(guard, /\/api\/shifts/);
  assert.match(guard, /\/api\/halls/);
  assert.match(guard, /ticketIdFromPath/);
});

test("outlet-scoped controllers are not required to duplicate denyPin helpers", () => {
  const controllersDir = join(root, "era-fnb-pos/nest/native/controllers");
  const sample = ["tickets__id_pay.ts", "halls.ts", "menu.ts", "shifts_close.ts"];
  for (const name of sample) {
    const src = readFileSync(join(controllersDir, name), "utf8");
    assert.match(
      src,
      /enterFnbStaff/,
      `${name} must use enterFnbStaff (central §27.5 guard)`,
    );
  }
});