#!/usr/bin/env node
// Read-only parity report: shell package vs era-lab-connector copies.
// Milestone 2.0b will make this list empty. This script changes nothing.
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const pairs = [
  ["packages/era-desktop-shell/go/quit/quit.go", "apps/era-lab-connector/internal/app/quit_policy.go"],
  ["packages/era-desktop-shell/go/crypto/dpapi_windows.go", "apps/era-lab-connector/internal/core/crypto/dpapi_windows.go"],
  ["packages/era-desktop-shell/go/crypto/dpapi_stub.go", "apps/era-lab-connector/internal/core/crypto/dpapi_stub.go"],
  ["packages/era-desktop-shell/go/crypto/aead.go", "apps/era-lab-connector/internal/core/crypto/aead.go"],
  ["packages/era-desktop-shell/go/paths/paths.go", "apps/era-lab-connector/internal/core/paths/paths.go"],
  ["packages/era-desktop-shell/go/verifyexe/verify.go", "apps/era-lab-connector/cmd/verify-exe/verify.go"],
  ["packages/era-desktop-shell/react/src/shell/menuKeyboard.ts", "apps/era-lab-connector/frontend/src/shell/menuKeyboard.ts"],
  ["packages/era-desktop-shell/react/src/shell/MenuBar.tsx", "apps/era-lab-connector/frontend/src/shell/MenuBar.tsx"],
  ["packages/era-desktop-shell/react/src/shell/shell.css", "apps/era-lab-connector/frontend/src/shell/shell.css"],
];

function sha(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 12);
}

let diff = 0;
for (const [left, right] of pairs) {
  const a = join(root, left);
  const b = join(root, right);
  if (!existsSync(a) || !existsSync(b)) {
    console.log(`MISSING ${left} :: ${right}`);
    diff++;
    continue;
  }
  const same = sha(a) === sha(b);
  if (!same) {
    diff++;
    console.log(`DIFF ${left} :: ${right}`);
  } else {
    console.log(`SAME ${left}`);
  }
}
console.log(`parity-check files=${pairs.length} diverged=${diff}`);
