/**
 * Guard: Azerbaijani LIS action strings must not use «bağla» (except window-close aria).
 * Run: npx tsc --noEmit (typecheck) && node scripts/lis-glossary-guard.mjs
 */
import az from "./az";

const BAGLA = "bağla";
const ALLOWED_BAGLA_KEYS = new Set<keyof typeof az>(["aria.windowClose"]);

function assertAzLisActionsNoBagla(): void {
  const violations: string[] = [];
  for (const key of Object.keys(az) as (keyof typeof az)[]) {
    if (!String(key).startsWith("act.")) continue;
    const value = az[key];
    if (typeof value !== "string") continue;
    if (value.toLowerCase().includes(BAGLA) && !ALLOWED_BAGLA_KEYS.has(key)) {
      violations.push(`${String(key)}: ${value}`);
    }
  }
  const ariaClose = az["aria.windowClose"];
  if (!ariaClose?.includes("bağla")) {
    violations.push(`aria.windowClose must contain «bağla» for window close (${ariaClose ?? "missing"})`);
  }
  if (violations.length > 0) {
    throw new Error(`az LIS action glossary guard failed:\n${violations.join("\n")}`);
  }
}

assertAzLisActionsNoBagla();