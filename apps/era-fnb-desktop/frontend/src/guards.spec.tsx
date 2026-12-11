import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PrinterSelect } from "@era/desktop-shell/dialogs/settingsControls";
import { leafItems } from "@era/desktop-shell/shell/menuConfig";
import { menusFor } from "./features/menus";

const root = dirname(fileURLToPath(import.meta.url));

describe("desktop guards", () => {
  it("every menu leaf is actionable or disabled with a reason", () => {
    for (const phase of ["connect", "ready"]) {
      for (const menu of menusFor(phase)) {
        for (const item of leafItems(menu.items)) {
          const ok = !item.disabled || Boolean(item.disabledReasonKey);
          expect(ok, item.id).toBe(true);
          expect(item.id.startsWith("_") || item.key, item.id).toBeTruthy();
        }
      }
    }
  });

  it("printer choice is a select", () => {
    const view = render(<PrinterSelect label="Printerlər" value="Adisyon" options={["Adisyon"]} onChange={() => undefined} />);
    expect(view.container.querySelector("select")).not.toBeNull();
    expect(view.container.querySelector('input[type="text"]')).toBeNull();
  });

  it("keeps App.tsx small and forbids card data literals", () => {
    const app = readFileSync(join(root, "App.tsx"), "utf8");
    expect(app.split("\n").length).toBeLessThanOrEqual(300);
    const files = walk(join(root));
    const blob = files.map((file) => readFileSync(file, "utf8")).join("\n");
    expect(blob).not.toMatch(/\b(cardNumber|last4|cvv|pan)\b/i);
    expect(blob).not.toMatch(/Nafta/i);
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
