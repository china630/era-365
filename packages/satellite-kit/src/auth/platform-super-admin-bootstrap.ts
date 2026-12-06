/**
 * Server/scripts-only bootstrap password helpers (uses Node fs).
 * Do not import from Next client / Edge bundles.
 */
import {
  generateLocalPassword,
  isProductionRuntime,
  readLocalCredential,
  writeLocalCredential,
} from "./local-credentials-file";

const MIN_BOOTSTRAP_PASSWORD_LEN = 12;
const LOCAL_CRED_KEY = "PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD";

function assertPasswordLength(password: string, source: string): string {
  if (password.length < MIN_BOOTSTRAP_PASSWORD_LEN) {
    throw new Error(
      `${source} must be at least ${MIN_BOOTSTRAP_PASSWORD_LEN} characters`,
    );
  }
  return password;
}

/**
 * Bootstrap / seed password for platform super-admins (local satellite login).
 * Source: env `PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD` (or `ECOSYSTEM_DEMO_PASSWORD`).
 * No hardcoded default. In production, missing env fails fast.
 * Outside production, generates once into git-ignored `tmp/era-local-credentials.md`.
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
  const generated = generateLocalPassword();
  const filePath = writeLocalCredential(LOCAL_CRED_KEY, generated);
  console.info(
    `[era] Generated local bootstrap password → ${filePath} (git-ignored)`,
  );
  return generated;
}

/**
 * Resolve ECOSYSTEM_DEMO_PASSWORD the same way (shared helper, no literals).
 */
export function ecosystemDemoPassword(): string {
  const fromEnv = process.env.ECOSYSTEM_DEMO_PASSWORD?.trim();
  if (fromEnv) {
    return assertPasswordLength(fromEnv, "ECOSYSTEM_DEMO_PASSWORD");
  }
  return platformSuperAdminBootstrapPassword();
}
