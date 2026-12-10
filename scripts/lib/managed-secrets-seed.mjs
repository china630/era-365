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

export const CONTAINER_BY_SECRET = {
  ORCHESTRATOR_INTERNAL_SERVICE_TOKEN: ["era-orchestrator", "era-finance-core", "era-hotel-pms", "era-clinic"],
  MDM_INTERNAL_SERVICE_TOKEN: ["era-hotel-pms", "era-clinic"],
  SATELLITE_BRIDGE_SECRET: ["era-orchestrator", "era-hotel-pms", "era-clinic", "era-fnb-pos"],
  PII_ENCRYPTION_KEY: ["era-orchestrator", "era-finance-core", "era-bank-core"],
  PII_BLIND_INDEX_KEY: ["era-orchestrator", "era-finance-core", "era-bank-core"],
  AUDIT_HASH_SECRET: ["era-finance-core"],
  PAYROLL_EXPORT_SIGN_SECRET: ["era-finance-core"],
  BANK_DBO_OTP_PEPPER: ["era-bank-core"],
  FINANCE_INTERNAL_SERVICE_TOKEN: ["era-wholesale"],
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
 * @param {{
 *   query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>,
 *   values: Record<string, string>,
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
    if (!incoming) {
      report.push({ name, status: "missing" });
      continue;
    }
    const current = byName.get(name);
    if (current) {
      let plain = "";
      try {
        plain = opts.decrypt(current, name);
      } catch {
        report.push({ name, status: "undecryptable" });
        continue;
      }
      if (plain === incoming) {
        report.push({ name, status: "unchanged" });
        continue;
      }
      report.push({ name, status: "differs" });
      continue;
    }
    if (opts.dryRun) {
      report.push({ name, status: "would-insert" });
      continue;
    }
    const ciphertext = opts.encrypt(incoming, name);
    await opts.query(
      `INSERT INTO era_managed_secrets (name, ciphertext, rotated_at, updated_at)
       VALUES ($1, $2, NOW(), NOW())`,
      [name, ciphertext],
    );
    report.push({ name, status: "inserted" });
  }
  return report;
}

export function reportLine(row) {
  return `${row.name} ${row.status}`;
}

export function newTestSecret() {
  return randomBytes(24).toString("base64url");
}
