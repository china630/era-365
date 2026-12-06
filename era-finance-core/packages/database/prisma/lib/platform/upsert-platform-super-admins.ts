import { randomBytes } from "crypto";
import fs from "fs";
import path from "path";
import type { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";

const DEFAULT_EMAILS = ["shirinov.chingiz@gmail.com"] as const;

const BCRYPT_ROUNDS = 10;
const MIN_BOOTSTRAP_PASSWORD_LEN = 12;
const LOCAL_CRED_KEY = "PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD";
const CRED_REL = path.join("tmp", "era-local-credentials.md");

export type UpsertPlatformSuperAdminsMode =
  | "preserve_password"
  | "reset_password";

function isProductionRuntime(): boolean {
  const node = process.env.NODE_ENV?.trim().toLowerCase();
  const era = process.env.ERA_ENV?.trim().toLowerCase();
  return node === "production" || era === "production";
}

function resolveCredentialsPath(): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(dir, "package.json"))) {
      return path.join(dir, CRED_REL);
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.join(process.cwd(), CRED_REL);
}

function readLocalCredential(key: string): string | null {
  const filePath = resolveCredentialsPath();
  if (!fs.existsSync(filePath)) return null;
  const text = fs.readFileSync(filePath, "utf8");
  const m = text.match(new RegExp(`^${key}=(.*)$`, "m"));
  return m?.[1]?.trim() || null;
}

function writeLocalCredential(key: string, value: string): string {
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

function assertPasswordLength(password: string, source: string): string {
  if (password.length < MIN_BOOTSTRAP_PASSWORD_LEN) {
    throw new Error(
      `${source} must be at least ${MIN_BOOTSTRAP_PASSWORD_LEN} characters`,
    );
  }
  return password;
}

/** Parse `PLATFORM_SUPER_ADMIN_EMAILS` (comma/semicolon/space separated). */
export function platformSuperAdminEmails(): readonly string[] {
  const raw = process.env.PLATFORM_SUPER_ADMIN_EMAILS?.trim();
  if (!raw) {
    if (isProductionRuntime()) return [];
    return DEFAULT_EMAILS;
  }
  const parsed = [
    ...new Set(
      raw
        .split(/[,;\s]+/)
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes("@")),
    ),
  ];
  if (parsed.length > 0) return parsed;
  if (isProductionRuntime()) return [];
  return DEFAULT_EMAILS;
}

/**
 * Bootstrap password for platform super-admins.
 * Env `PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD` (or `ECOSYSTEM_DEMO_PASSWORD`).
 * No hardcoded default. Production without env fails; local generates into tmp.
 */
export function platformSuperAdminBootstrapPassword(): string {
  const fromEnv =
    process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD?.trim() ||
    process.env.ECOSYSTEM_DEMO_PASSWORD?.trim();
  if (fromEnv) {
    return assertPasswordLength(
      fromEnv,
      "PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD",
    );
  }
  if (isProductionRuntime()) {
    throw new Error(
      "PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD (or ECOSYSTEM_DEMO_PASSWORD) required in production",
    );
  }
  const prior = readLocalCredential(LOCAL_CRED_KEY);
  if (prior) return assertPasswordLength(prior, LOCAL_CRED_KEY);
  const generated = randomBytes(18).toString("base64url");
  const filePath = writeLocalCredential(LOCAL_CRED_KEY, generated);
  console.info(
    `[era] Generated local bootstrap password → ${filePath} (git-ignored)`,
  );
  return generated;
}

/**
 * @deprecated use platformSuperAdminBootstrapPassword() — lazy, never evaluate at import.
 */
export function PLATFORM_SUPER_ADMIN_DEFAULT_PASSWORD(): string {
  return platformSuperAdminBootstrapPassword();
}

/** @deprecated use platformSuperAdminEmails() */
export function PLATFORM_SUPER_ADMIN_EMAILS(): readonly string[] {
  return platformSuperAdminEmails();
}

/**
 * Resolve upsert mode from argv.
 * Default: preserve_password. `--reset-password` requires `--i-know-this-resets-prod` in production.
 */
export function resolveUpsertModeFromArgv(
  argv: readonly string[] = process.argv,
): UpsertPlatformSuperAdminsMode {
  if (!argv.includes("--reset-password")) return "preserve_password";
  if (
    isProductionRuntime() &&
    !argv.includes("--i-know-this-resets-prod")
  ) {
    throw new Error(
      "In production, --reset-password also requires --i-know-this-resets-prod",
    );
  }
  return "reset_password";
}

/**
 * Ensures listed users exist with `isSuperAdmin: true` (Finance DB during legacy auth).
 * Orchestrator is canonical IdP — keep both DBs in sync via `tools/bootstrap-local.mjs`.
 * - `preserve_password`: only ensure `isSuperAdmin` on update (default).
 * - `reset_password`: set bootstrap password on every upsert.
 */
export async function upsertPlatformSuperAdmins(
  prisma: PrismaClient,
  mode: UpsertPlatformSuperAdminsMode = "preserve_password",
): Promise<void> {
  const emails = platformSuperAdminEmails();
  if (emails.length === 0) {
    throw new Error(
      "PLATFORM_SUPER_ADMIN_EMAILS required (empty allowlist — refusing upsert)",
    );
  }
  let hash: string | null = null;
  async function ensureHash(): Promise<string> {
    if (!hash) {
      hash = await bcrypt.hash(
        platformSuperAdminBootstrapPassword(),
        BCRYPT_ROUNDS,
      );
    }
    return hash;
  }
  for (const emailRaw of emails) {
    const email = emailRaw.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (!existing) {
      await prisma.user.create({
        data: {
          email,
          passwordHash: await ensureHash(),
          isSuperAdmin: true,
        },
      });
    } else {
      await prisma.user.update({
        where: { email },
        data: {
          isSuperAdmin: true,
          ...(mode === "reset_password"
            ? { passwordHash: await ensureHash() }
            : {}),
        },
      });
    }
  }
}
