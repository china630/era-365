import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const REL = path.join("tmp", "era-local-credentials.md");

function resolveCredentialsPath(): string {
  // Prefer monorepo root (walk up looking for package.json with workspaces / scripts)
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    const candidate = path.join(dir, REL);
    const pkg = path.join(dir, "package.json");
    if (fs.existsSync(pkg)) {
      return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.join(process.cwd(), REL);
}

/** Append or update a key=value section in the git-ignored local credentials file. */
export function writeLocalCredential(key: string, value: string): string {
  const filePath = resolveCredentialsPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  let existing = "";
  if (fs.existsSync(filePath)) {
    existing = fs.readFileSync(filePath, "utf8");
  }
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  let next: string;
  if (re.test(existing)) {
    next = existing.replace(re, line);
  } else {
    const header = existing.includes("# ERA local credentials")
      ? ""
      : "# ERA local credentials (git-ignored — do not commit)\n";
    next = `${existing}${existing && !existing.endsWith("\n") ? "\n" : ""}${header}${line}\n`;
  }
  fs.writeFileSync(filePath, next, { encoding: "utf8", mode: 0o600 });
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    /* windows */
  }
  return filePath;
}

export function readLocalCredential(key: string): string | null {
  const filePath = resolveCredentialsPath();
  if (!fs.existsSync(filePath)) return null;
  const text = fs.readFileSync(filePath, "utf8");
  const m = text.match(new RegExp(`^${key}=(.*)$`, "m"));
  return m?.[1]?.trim() || null;
}

/** Random password suitable for local bootstrap (≥ 24 chars base64url). */
export function generateLocalPassword(): string {
  return randomBytes(18).toString("base64url");
}

export function localCredentialsPath(): string {
  return resolveCredentialsPath();
}

export function isProductionRuntime(): boolean {
  const node = process.env.NODE_ENV?.trim().toLowerCase();
  const era = process.env.ERA_ENV?.trim().toLowerCase();
  return node === "production" || era === "production";
}
