/**
 * Server-only lab demo credentials. Do not import from client / Next bundles.
 * Prefer `@era/contracts/lab-demo-server` subpath over the package root.
 */
import { randomBytes, randomInt } from "crypto";
import fs from "fs";
import path from "path";
import { ERA_LAB_DEMO } from "./lab-demo";

const CRED_FILE = path.join("tmp", "era-local-credentials.md");

function isProduction(): boolean {
  const node = process.env.NODE_ENV?.trim().toLowerCase();
  const era = process.env.ERA_ENV?.trim().toLowerCase();
  return node === "production" || era === "production";
}

function resolveCredPath(): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(dir, "package.json"))) {
      return path.join(dir, CRED_FILE);
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.join(process.cwd(), CRED_FILE);
}

function readCred(key: string): string | null {
  const p = resolveCredPath();
  if (!fs.existsSync(p)) return null;
  const m = fs.readFileSync(p, "utf8").match(new RegExp(`^${key}=(.*)$`, "m"));
  return m?.[1]?.trim() || null;
}

function writeCred(key: string, value: string): string {
  const p = resolveCredPath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  let existing = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  const next = re.test(existing)
    ? existing.replace(re, line)
    : `${existing}${existing && !existing.endsWith("\n") ? "\n" : ""}# ERA local credentials (git-ignored)\n${line}\n`;
  fs.writeFileSync(p, next, { encoding: "utf8", mode: 0o600 });
  return p;
}

function requireOrGenerate(
  envKeys: string[],
  localKey: string,
  generate: () => string,
): string {
  for (const k of envKeys) {
    const v = process.env[k]?.trim();
    if (v) return v;
  }
  if (isProduction()) {
    throw new Error(`${envKeys[0]} required in production`);
  }
  const prior = readCred(localKey);
  if (prior) return prior;
  const generated = generate();
  const filePath = writeCred(localKey, generated);
  console.info(`[era] Generated ${localKey} → ${filePath} (git-ignored)`);
  return generated;
}

export type EraLabDemoCredentials = {
  ownerPassword: string;
  cashierPin: string;
  waiterPin: string;
};

/** Resolve lab demo credentials from env or local generated file. */
export function resolveLabDemoCredentials(): EraLabDemoCredentials {
  return {
    ownerPassword: requireOrGenerate(
      ["LAB_DEMO_OWNER_PASSWORD", "ECOSYSTEM_DEMO_PASSWORD"],
      "LAB_DEMO_OWNER_PASSWORD",
      () => randomBytes(18).toString("base64url"),
    ),
    cashierPin: requireOrGenerate(
      ["LAB_DEMO_CASHIER_PIN"],
      "LAB_DEMO_CASHIER_PIN",
      () => String(randomInt(100000, 999999)),
    ),
    waiterPin: requireOrGenerate(
      ["LAB_DEMO_WAITER_PIN"],
      "LAB_DEMO_WAITER_PIN",
      () => String(randomInt(100000, 999999)),
    ),
  };
}

/** Public metadata + resolved server credentials (seed scripts only). */
export function eraLabDemoWithCredentials() {
  return { ...ERA_LAB_DEMO, ...resolveLabDemoCredentials() };
}
