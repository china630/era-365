"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.platformSuperAdminEmails = platformSuperAdminEmails;
exports.platformSuperAdminBootstrapPassword = platformSuperAdminBootstrapPassword;
exports.PLATFORM_SUPER_ADMIN_DEFAULT_PASSWORD = PLATFORM_SUPER_ADMIN_DEFAULT_PASSWORD;
exports.PLATFORM_SUPER_ADMIN_EMAILS = PLATFORM_SUPER_ADMIN_EMAILS;
exports.resolveUpsertModeFromArgv = resolveUpsertModeFromArgv;
exports.upsertPlatformSuperAdmins = upsertPlatformSuperAdmins;
const crypto_1 = require("crypto");
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const DEFAULT_EMAILS = ["shirinov.chingiz@gmail.com"];
const BCRYPT_ROUNDS = 10;
const MIN_BOOTSTRAP_PASSWORD_LEN = 12;
const LOCAL_CRED_KEY = "PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD";
const CRED_REL = path_1.default.join("tmp", "era-local-credentials.md");
function isProductionRuntime() {
    const node = process.env.NODE_ENV?.trim().toLowerCase();
    const era = process.env.ERA_ENV?.trim().toLowerCase();
    return node === "production" || era === "production";
}
function resolveCredentialsPath() {
    let dir = process.cwd();
    for (let i = 0; i < 8; i++) {
        if (fs_1.default.existsSync(path_1.default.join(dir, "package.json"))) {
            return path_1.default.join(dir, CRED_REL);
        }
        const parent = path_1.default.dirname(dir);
        if (parent === dir)
            break;
        dir = parent;
    }
    return path_1.default.join(process.cwd(), CRED_REL);
}
function readLocalCredential(key) {
    const filePath = resolveCredentialsPath();
    if (!fs_1.default.existsSync(filePath))
        return null;
    const text = fs_1.default.readFileSync(filePath, "utf8");
    const m = text.match(new RegExp(`^${key}=(.*)$`, "m"));
    return m?.[1]?.trim() || null;
}
function writeLocalCredential(key, value) {
    const filePath = resolveCredentialsPath();
    fs_1.default.mkdirSync(path_1.default.dirname(filePath), { recursive: true });
    let existing = "";
    if (fs_1.default.existsSync(filePath)) {
        existing = fs_1.default.readFileSync(filePath, "utf8");
    }
    const line = `${key}=${value}`;
    const re = new RegExp(`^${key}=.*$`, "m");
    let next;
    if (re.test(existing)) {
        next = existing.replace(re, line);
    }
    else {
        const header = existing.includes("# ERA local credentials")
            ? ""
            : "# ERA local credentials (git-ignored — do not commit)\n";
        next = `${existing}${existing && !existing.endsWith("\n") ? "\n" : ""}${header}${line}\n`;
    }
    fs_1.default.writeFileSync(filePath, next, { encoding: "utf8", mode: 0o600 });
    try {
        fs_1.default.chmodSync(filePath, 0o600);
    }
    catch {
        /* windows */
    }
    return filePath;
}
function assertPasswordLength(password, source) {
    if (password.length < MIN_BOOTSTRAP_PASSWORD_LEN) {
        throw new Error(`${source} must be at least ${MIN_BOOTSTRAP_PASSWORD_LEN} characters`);
    }
    return password;
}
/** Parse `PLATFORM_SUPER_ADMIN_EMAILS` (comma/semicolon/space separated). */
function platformSuperAdminEmails() {
    const raw = process.env.PLATFORM_SUPER_ADMIN_EMAILS?.trim();
    if (!raw) {
        if (isProductionRuntime())
            return [];
        return DEFAULT_EMAILS;
    }
    const parsed = [
        ...new Set(raw
            .split(/[,;\s]+/)
            .map((e) => e.trim().toLowerCase())
            .filter((e) => e.includes("@"))),
    ];
    if (parsed.length > 0)
        return parsed;
    if (isProductionRuntime())
        return [];
    return DEFAULT_EMAILS;
}
/**
 * Bootstrap password for platform super-admins.
 * Env `PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD` (or `ECOSYSTEM_DEMO_PASSWORD`).
 * No hardcoded default. Production without env fails; local generates into tmp.
 */
function platformSuperAdminBootstrapPassword() {
    const fromEnv = process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD?.trim() ||
        process.env.ECOSYSTEM_DEMO_PASSWORD?.trim();
    if (fromEnv) {
        return assertPasswordLength(fromEnv, "PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD");
    }
    if (isProductionRuntime()) {
        throw new Error("PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD (or ECOSYSTEM_DEMO_PASSWORD) required in production");
    }
    const prior = readLocalCredential(LOCAL_CRED_KEY);
    if (prior)
        return assertPasswordLength(prior, LOCAL_CRED_KEY);
    const generated = (0, crypto_1.randomBytes)(18).toString("base64url");
    const filePath = writeLocalCredential(LOCAL_CRED_KEY, generated);
    console.info(`[era] Generated local bootstrap password → ${filePath} (git-ignored)`);
    return generated;
}
/**
 * @deprecated use platformSuperAdminBootstrapPassword() — lazy, never evaluate at import.
 */
function PLATFORM_SUPER_ADMIN_DEFAULT_PASSWORD() {
    return platformSuperAdminBootstrapPassword();
}
/** @deprecated use platformSuperAdminEmails() */
function PLATFORM_SUPER_ADMIN_EMAILS() {
    return platformSuperAdminEmails();
}
/**
 * Resolve upsert mode from argv.
 * Default: preserve_password. `--reset-password` requires `--i-know-this-resets-prod` in production.
 */
function resolveUpsertModeFromArgv(argv = process.argv) {
    if (!argv.includes("--reset-password"))
        return "preserve_password";
    if (isProductionRuntime() && !argv.includes("--i-know-this-resets-prod")) {
        throw new Error("In production, --reset-password also requires --i-know-this-resets-prod");
    }
    return "reset_password";
}
/**
 * Ensures platform super-admin users exist (Orchestrator canonical IdP).
 * - `preserve_password`: only ensure `isSuperAdmin` on update (default).
 * - `reset_password`: set bootstrap password on every upsert.
 */
async function upsertPlatformSuperAdmins(prisma, mode = "preserve_password") {
    const emails = platformSuperAdminEmails();
    if (emails.length === 0) {
        throw new Error("PLATFORM_SUPER_ADMIN_EMAILS required (empty allowlist — refusing upsert)");
    }
    let hash = null;
    async function ensureHash() {
        if (!hash) {
            hash = await bcryptjs_1.default.hash(platformSuperAdminBootstrapPassword(), BCRYPT_ROUNDS);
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
        }
        else {
            await prisma.user.update({
                where: { email },
                data: {
                    isSuperAdmin: true,
                    ...(mode === "reset_password" ? { passwordHash: await ensureHash() } : {}),
                },
            });
        }
    }
}
