/**
 * Open an audit-chain epoch anchored to each chain's current tip.
 * Does not reseal history.
 *
 *   npx tsx scripts/audit-epoch-open.ts --target finance
 *   npx tsx scripts/audit-epoch-open.ts --target orchestrator
 *
 * Requires AUDIT_HASH_SECRET and AUDIT_HASH_SECRET_ID (a new id, not legacy).
 * Put the previous secret in AUDIT_HASH_SECRET_PREVIOUS as legacy:<material>.
 * Database: FINANCE_DATABASE_URL or ORCHESTRATOR_DATABASE_URL (DATABASE_URL fallback).
 */
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { LEGACY_KEY_ID } from "../packages/satellite-kit/src/security/pii-keyring";
import {
  assertEpochOpenAllowed,
  loadAuditHashRing,
} from "../packages/satellite-kit/src/security/audit-epoch";
import { getSecret } from "../packages/satellite-kit/src/secrets/read";
import { ensureManagedSecretsFresh } from "../packages/satellite-kit/src/secrets/store";

function arg(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

function databaseUrl(target: "finance" | "orchestrator"): string {
  const names =
    target === "finance"
      ? ["FINANCE_DATABASE_URL", "DATABASE_URL"]
      : ["ORCHESTRATOR_DATABASE_URL", "DATABASE_URL"];
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  throw new Error(`Set ${names.join(" or ")} for target ${target}`);
}

async function main() {
  const target = arg("--target");
  if (target !== "finance" && target !== "orchestrator") {
    throw new Error("--target must be finance or orchestrator");
  }
  await ensureManagedSecretsFresh();
  const currentSecret = getSecret("AUDIT_HASH_SECRET").trim();
  const currentId = process.env.AUDIT_HASH_SECRET_ID?.trim() ?? "";
  const { ring } = loadAuditHashRing({
    currentSecret,
    currentId,
    previousList: process.env.AUDIT_HASH_SECRET_PREVIOUS,
  });
  const require = createRequire(resolve(__dirname, "../era-finance-core/package.json"));
  const { Client } = require("pg") as typeof import("pg");
  const client = new Client({ connectionString: databaseUrl(target) });
  await client.connect();
  try {
    const tips = await client.query<{ organization_id: string | null; hash: string | null }>(
      `SELECT DISTINCT ON (organization_id) organization_id, hash
       FROM audit_logs
       ORDER BY organization_id, created_at DESC, id DESC`,
    );
    const hashed = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM audit_logs WHERE hash IS NOT NULL`,
    );
    const latest = await client.query<{ epoch: number; key_id: string }>(
      `SELECT epoch, key_id FROM audit_chain_epochs ORDER BY epoch DESC LIMIT 1`,
    );
    assertEpochOpenAllowed({
      currentKeyId: currentId,
      ringKeyIds: ring.entries.map((entry) => entry.id),
      latestEpochKeyId: latest.rows[0]?.key_id ?? null,
      hashedRowCount: Number(hashed.rows[0]?.count ?? "0"),
    });
    const nextEpoch = (latest.rows[0]?.epoch ?? 0) + 1;
    const startedAt = new Date();
    const chains = tips.rows.length > 0 ? tips.rows : [{ organization_id: null, hash: null }];
    for (const chain of chains) {
      await client.query(
        `INSERT INTO audit_chain_epochs (id, epoch, key_id, organization_id, anchor_hash, started_at)
         VALUES (uuid_generate_v4(), $1, $2, $3, $4, $5)`,
        [nextEpoch, ring.currentId, chain.organization_id, chain.hash, startedAt],
      );
    }
    process.stdout.write(
      `opened epoch=${nextEpoch} keyId=${ring.currentId} chains=${chains.length} legacyInRing=${ring.entries.some((entry) => entry.id === LEGACY_KEY_ID)}\n`,
    );
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "epoch open failed";
  process.stderr.write(`${message.replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://***")}\n`);
  process.exit(1);
});
