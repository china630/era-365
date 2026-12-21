import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { navFor } from "./features/menus";

const root = dirname(fileURLToPath(import.meta.url));

describe("desktop guards", () => {
  it("every nav item is actionable or disabled with a reason", () => {
    for (const profile of ["CASHIER", "MANAGER", "KDS", "WAITER_KIOSK"]) {
      for (const item of navFor(profile)) {
        const ok = !item.disabled || Boolean(item.disabledReasonKey);
        expect(ok, item.id).toBe(true);
        expect(item.id && item.key, item.id).toBeTruthy();
      }
    }
  });

  it("keeps App.tsx small and forbids card data literals", () => {
    const app = readFileSync(join(root, "App.tsx"), "utf8");
    expect(app.split("\n").length).toBeLessThanOrEqual(300);
    const files = walk(join(root));
    const blob = files.map((file) => readFileSync(file, "utf8")).join("\n");
    expect(blob).not.toMatch(/\b(cardNumber|last4|cvv|pan)\b/i);
    expect(blob).not.toMatch(/Nafta/i);
  });

  it("does not leave raw unstyled form controls in feature screens", () => {
    const files = walk(join(root, "features")).concat(walk(join(root, "ui")));
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text.includes("<button") ? /className=/.test(text) : true, file).toBe(true);
    }
  });
});

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else if ((path.endsWith(".ts") || path.endsWith(".tsx")) && !path.includes(".spec.")) out.push(path);
  }
  return out;
}
