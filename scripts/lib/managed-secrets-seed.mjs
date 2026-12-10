/**
 * Idempotent copy of the managed secrets into era_managed_secrets.
 * Prints names and statuses only. Never prints values.
 */
import { randomBytes } from "node:crypto";

export const MANAGED_SECRET_NAMES = [
  "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN",
  "MDM_INTERNAL_SERVICE_TOKEN",
  "SATELLITE_BRIDGE_SECRET",
  "PII_ENCRYPTION_KEY",
  "PII_BLIND_INDEX_KEY",
  "AUDIT_HASH_SECRET",
  "PAYROLL_EXPORT_SIGN_SECRET",
  "BANK_DBO_OTP_PEPPER",
  "FINANCE_INTERNAL_SERVICE_TOKEN",
  "ERA_JWT_SECRET",
  "AUTH_JWT_SECRET",
  "BANK_DBO_JWT_SECRET",
  "CONTROL_PLANE_SERVICE_TOKEN",
  "SATELLITE_EVENT_SERVICE_TOKEN",
  "DATA_HUB_SERVICE_TOKEN",
  "BANK_CORE_SERVICE_TOKEN",
  "CLINIC_BRIDGE_SECRET",
  "POS_BRIDGE_SECRET",
  "FNB_POS_WEBHOOK_SECRET",
  "ERA_GUEST_QR_SECRET",
  "HOTEL_SECRET_BOX_KEY",
];

/** These three are copied as-is. The seed never generates a replacement. */
export const STRICT_CURRENT_NAMES = new Set([
  "PII_ENCRYPTION_KEY",
  "PII_BLIND_INDEX_KEY",
  "AUDIT_HASH_SECRET",
]);

/**
 * How a missing container env is resolved.
 * container: running process env only. Empty fails the seed.
 * container-or-generated: empty means no durable value exists (short-lived signature, OTP pepper, or a token both sides will read from this table). Generate once.
 * container-or-derived: HOTEL_SECRET_BOX_KEY falls back to AUTH_JWT_SECRET inside era-hotel-pms (the key old hotel code uses today).
 * container-or-derived-or-generated: ERA_GUEST_QR_SECRET, then ERA_GUEST_IDENTITY_SECRET on era-orchestrator, then a new value. Guest QR tokens are short-lived.
 */
export const SECRET_SOURCE_POLICY = {
  ORCHESTRATOR_INTERNAL_SERVICE_TOKEN: "container",
  MDM_INTERNAL_SERVICE_TOKEN: "container",
  SATELLITE_BRIDGE_SECRET: "container",
  PII_ENCRYPTION_KEY: "container",
  PII_BLIND_INDEX_KEY: "container",
  AUDIT_HASH_SECRET: "container",
  PAYROLL_EXPORT_SIGN_SECRET: "container-or-generated",
  BANK_DBO_OTP_PEPPER: "container-or-generated",
  FINANCE_INTERNAL_SERVICE_TOKEN: "container-or-generated",
  ERA_JWT_SECRET: "container",
  AUTH_JWT_SECRET: "container",
  BANK_DBO_JWT_SECRET: "container",
  CONTROL_PLANE_SERVICE_TOKEN: "container",
  SATELLITE_EVENT_SERVICE_TOKEN: "container",
  DATA_HUB_SERVICE_TOKEN: "container",
  BANK_CORE_SERVICE_TOKEN: "container",
  CLINIC_BRIDGE_SECRET: "container",
  POS_BRIDGE_SECRET: "container",
  FNB_POS_WEBHOOK_SECRET: "container",
  ERA_GUEST_QR_SECRET: "container-or-derived-or-generated",
  HOTEL_SECRET_BOX_KEY: "container-or-derived",
};

export const CONTAINER_BY_SECRET = {
  ORCHESTRATOR_INTERNAL_SERVICE_TOKEN: ["era-orchestrator", "era-finance-core", "era-hotel-pms", "era-clinic"],
  MDM_INTERNAL_SERVICE_TOKEN: ["era-hotel-pms", "era-clinic"],
  SATELLITE_BRIDGE_SECRET: ["era-orchestrator", "era-hotel-pms", "era-clinic", "era-fnb-pos"],
  PII_ENCRYPTION_KEY: ["era-orchestrator", "era-finance-core", "era-bank-core"],
  PII_BLIND_INDEX_KEY: ["era-orchestrator", "era-finance-core", "era-bank-core"],
  AUDIT_HASH_SECRET: ["era-finance-core"],
  PAYROLL_EXPORT_SIGN_SECRET: ["era-finance-core"],
  BANK_DBO_OTP_PEPPER: ["era-bank-core"],
  FINANCE_INTERNAL_SERVICE_TOKEN: ["era-wholesale", "era-finance-core", "era-orchestrator"],
  ERA_JWT_SECRET: ["era-orchestrator", "era-finance-core"],
  AUTH_JWT_SECRET: ["era-hotel-pms", "era-clinic", "era-fnb-pos", "era-retail-pos", "era-bank"],
  BANK_DBO_JWT_SECRET: ["era-bank-core", "era-bank-dbo"],
  CONTROL_PLANE_SERVICE_TOKEN: ["era-orchestrator", "era-finance-core", "era-data-hub", "era-hotel-pms", "era-clinic"],
  SATELLITE_EVENT_SERVICE_TOKEN: ["era-orchestrator", "era-finance-core", "era-hotel-pms", "era-clinic", "era-bank-core"],
  DATA_HUB_SERVICE_TOKEN: ["era-data-hub", "era-orchestrator", "era-finance-core"],
  BANK_CORE_SERVICE_TOKEN: ["era-bank-core", "era-bank", "era-bank-dbo"],
  CLINIC_BRIDGE_SECRET: ["era-orchestrator", "era-clinic"],
  POS_BRIDGE_SECRET: ["era-hotel-pms", "era-fnb-pos", "era-retail-pos"],
  FNB_POS_WEBHOOK_SECRET: ["era-fnb-pos"],
  ERA_GUEST_QR_SECRET: ["era-orchestrator"],
  HOTEL_SECRET_BOX_KEY: ["era-hotel-pms"],
};

const CREATE_SQL = `
CREATE TABLE IF NOT EXISTS era_managed_secrets (
  name varchar(128) PRIMARY KEY,
  ciphertext text NOT NULL,
  previous_ciphertext text,
  previous_valid_until timestamptz(6),
  rotated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

/**
 * @param {string[]} values
 */
export function sameSecret(values) {
  const present = values.filter((value) => value != null && value !== "");
  if (present.length === 0) return { status: "missing", value: "" };
  const first = present[0];
  if (present.some((value) => value !== first)) return { status: "mismatch", value: "" };
  return { status: "ok", value: first };
}

/**
 * Pick the value the running process effectively uses. Does not print it.
 * @param {string} name
 * @param {{ containerValues: string[], derivedValue?: string, generate: () => string }} input
 * @returns {{ source: "container" | "derived" | "generated" | "missing", value: string, mismatch: boolean }}
 */
export function resolveSecretSource(name, input) {
  const policy = SECRET_SOURCE_POLICY[name] ?? "container";
  const agreed = sameSecret(input.containerValues ?? []);
  if (agreed.status === "mismatch") {
    return { source: "container", value: "", mismatch: true };
  }
  if (agreed.value) return { source: "container", value: agreed.value, mismatch: false };
  if (policy === "container-or-derived" || policy === "container-or-derived-or-generated") {
    const derived = input.derivedValue?.trim() ?? "";
    if (derived) return { source: "derived", value: derived, mismatch: false };
  }
  if (policy === "container-or-generated" || policy === "container-or-derived-or-generated") {
    return { source: "generated", value: input.generate(), mismatch: false };
  }
  return { source: "missing", value: "", mismatch: false };
}

/**
 * @param {{
 *   query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>,
 *   values: Record<string, string>,
 *   sources?: Record<string, string>,
 *   dryRun: boolean,
 *   encrypt: (plain: string, name: string) => string,
 *   decrypt: (payload: string, name: string) => string,
 * }} opts
 */
export async function seedManagedSecrets(opts) {
  /** @type {Array<{ name: string, status: string }>} */
  const report = [];
  if (!opts.dryRun) {
    await opts.query(CREATE_SQL);
  }
  const existing = await opts.query(
    "SELECT name, ciphertext FROM era_managed_secrets",
  ).catch((err) => {
    if (opts.dryRun && err && err.code === "42P01") return { rows: [] };
    throw err;
  });
  const byName = new Map(existing.rows.map((row) => [String(row.name), String(row.ciphertext)]));
  for (const name of MANAGED_SECRET_NAMES) {
    const incoming = opts.values[name]?.trim() ?? "";
    const source = opts.sources?.[name] ?? (incoming ? "container" : "missing");
    const current = byName.get(name);
    if (source === "generated" && current) {
      report.push({ name, status: "unchanged", source });
      continue;
    }
    if (!incoming) {
      report.push({ name, status: "missing", source });
      continue;
    }
    if (current) {
      let plain = "";
      try {
        plain = opts.decrypt(current, name);
      } catch {
        report.push({ name, status: "undecryptable", source });
        continue;
      }
      if (plain === incoming) {
        report.push({ name, status: "unchanged", source });
        continue;
      }
      report.push({ name, status: "differs", source });
      continue;
    }
    if (opts.dryRun) {
      report.push({ name, status: "would-insert", source });
      continue;
    }
    const ciphertext = opts.encrypt(incoming, name);
    await opts.query(
      `INSERT INTO era_managed_secrets (name, ciphertext, rotated_at, updated_at)
       VALUES ($1, $2, NOW(), NOW())`,
      [name, ciphertext],
    );
    report.push({ name, status: "inserted", source });
  }
  return report;
}

export function reportLine(row) {
  const source = row.source ? `${row.source} ` : "";
  return `${row.name} ${source}${row.status}`;
}

export function newTestSecret() {
  return randomBytes(24).toString("base64url");
}

/** 32 bytes. Callers log the word "generated" and never the return value. */
export function generateManagedSecret() {
  return randomBytes(32).toString("base64url");
}
