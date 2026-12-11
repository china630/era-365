/**
 * Idempotent PII re-encrypt + blind-index recompute.
 *
 *   npx tsx scripts/pii-reencrypt.ts --target all --dry-run --batch-size 200
 *   npx tsx scripts/pii-reencrypt.ts --target mdm --resume
 *
 * Targets: mdm | orchestrator | finance | bank-core | clinic | all
 * Env (names only): MDM_DATABASE_URL, ORCHESTRATOR_DATABASE_URL, FINANCE_DATABASE_URL,
 * BANK_CORE_DATABASE_URL, CLINIC_DATABASE_URL. DATABASE_URL is the fallback for a single target.
 * Keys: PII_ENCRYPTION_KEY, PII_ENCRYPTION_KEY_ID, PII_ENCRYPTION_KEY_PREVIOUS,
 *       PII_BLIND_INDEX_KEY, PII_BLIND_INDEX_KEY_ID, PII_BLIND_INDEX_KEY_PREVIOUS.
 *
 * Does not print key material or connection strings.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import {
  decryptWithRing,
  encryptWithRing,
  isCurrentCipher,
  loadKeyRing,
  type KeyRing,
} from "../packages/satellite-kit/src/security/pii-keyring";
import {
  finBlindLabel,
  identifierBlindLabel,
  phoneBlindLabel,
  voenBlindLabel,
  type PersonIdentifierTypeKey,
} from "../packages/satellite-kit/src/security/pii-labels";
import {
  reencryptTable,
  type TableCounters,
  type TableJob,
} from "../packages/satellite-kit/src/security/pii-reencrypt-table";
import { getSecret } from "../packages/satellite-kit/src/secrets/read";
import { ensureManagedSecretsFresh } from "../packages/satellite-kit/src/secrets/store";

type Target = "mdm" | "orchestrator" | "finance" | "bank-core" | "clinic";

const IDENTIFIER_TYPES = new Set([
  "AZ_FIN",
  "PASSPORT",
  "RESIDENCE_PERMIT",
  "NATIONAL_ID",
  "ERA_SURROGATE",
]);

function ring(primary: "PII_ENCRYPTION_KEY" | "PII_BLIND_INDEX_KEY"): KeyRing {
  const raw = getSecret(primary).trim();
  const idName = primary === "PII_ENCRYPTION_KEY" ? "PII_ENCRYPTION_KEY_ID" : "PII_BLIND_INDEX_KEY_ID";
  const prevName =
    primary === "PII_ENCRYPTION_KEY" ? "PII_ENCRYPTION_KEY_PREVIOUS" : "PII_BLIND_INDEX_KEY_PREVIOUS";
  if (raw) {
    return loadKeyRing({
      currentMaterial: raw,
      currentId: process.env[idName],
      previousList: process.env[prevName],
    });
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(`${primary} is required in production`);
  }
  return loadKeyRing({
    fallbackKey: createHash("sha256").update(`${primary}:erafinance-dev-fallback`).digest(),
    currentId: process.env[idName],
    previousList: process.env[prevName],
  });
}

function arg(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function databaseUrl(target: Target): string {
  const specific: Record<Target, string[]> = {
    mdm: ["MDM_DATABASE_URL"],
    orchestrator: ["ORCHESTRATOR_DATABASE_URL", "DATABASE_URL"],
    finance: ["FINANCE_DATABASE_URL", "DATABASE_URL"],
    "bank-core": ["BANK_CORE_DATABASE_URL", "DATABASE_URL"],
    clinic: ["CLINIC_DATABASE_URL", "DATABASE_URL"],
  };
  for (const name of specific[target]) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  throw new Error(`Set ${specific[target].join(" or ")} for target ${target}`);
}

const cipher = (column: string) => ({ column });

const jobs: Record<Target, TableJob[]> = {
  mdm: [
    {
      table: "global_natural_persons",
      idColumn: "id",
      extraColumns: ["nationality"],
      ciphers: [
        "fin_cipher",
        "first_name_cipher",
        "middle_name_cipher",
        "last_name_cipher",
        "full_name_cipher",
        "phone_cipher",
        "email_cipher",
      ].map(cipher),
      blinds: [
        { column: "fin_blind_index", fromCipher: "fin_cipher", label: (plain) => finBlindLabel(plain) },
        {
          column: "phone_blind_index",
          fromCipher: "phone_cipher",
          label: (plain, row) => phoneBlindLabel(plain, String(row.nationality ?? "") || null),
        },
      ],
    },
    {
      table: "person_hr_profiles",
      idColumn: "id",
      ciphers: ["education_cipher", "specialty_cipher"].map(cipher),
      blinds: [],
    },
    {
      table: "person_addresses",
      idColumn: "id",
      ciphers: ["line_cipher", "city_cipher", "region_cipher", "postal_cipher"].map(cipher),
      blinds: [],
    },
    {
      table: "person_kin_contacts",
      idColumn: "id",
      ciphers: ["name_cipher", "phone_cipher"].map(cipher),
      blinds: [],
    },
    {
      table: "person_identity_documents",
      idColumn: "id",
      ciphers: ["series_cipher", "number_cipher", "issued_by_cipher"].map(cipher),
      blinds: [],
    },
    {
      table: "person_identifiers",
      idColumn: "id",
      extraColumns: ["type", "issuing_country"],
      ciphers: ["value_cipher"].map(cipher),
      blinds: [
        {
          column: "blind_index",
          fromCipher: "value_cipher",
          label: (plain, row) => {
            const type = String(row.type ?? "");
            if (!IDENTIFIER_TYPES.has(type)) return null;
            return identifierBlindLabel(type as PersonIdentifierTypeKey, String(row.issuing_country ?? "AZ"), plain);
          },
        },
      ],
    },
    {
      table: "global_legal_entities",
      idColumn: "id",
      ciphers: ["tax_id_cipher", "name_cipher"].map(cipher),
      blinds: [
        { column: "tax_id_blind_index", fromCipher: "tax_id_cipher", label: (plain) => voenBlindLabel(plain) },
      ],
    },
  ],
  orchestrator: [
    {
      table: "users",
      idColumn: "id",
      ciphers: ["first_name_cipher", "last_name_cipher"].map(cipher),
      blinds: [],
    },
    {
      table: "organizations",
      idColumn: "id",
      ciphers: ["tax_id_cipher"].map(cipher),
      blinds: [
        { column: "tax_id_blind_index", fromCipher: "tax_id_cipher", label: (plain) => voenBlindLabel(plain) },
      ],
    },
    {
      table: "organization_access_credentials",
      idColumn: "id",
      ciphers: ["secret_cipher"].map(cipher),
      blinds: [],
    },
    {
      table: "satellite_endpoints",
      idColumn: "id",
      ciphers: ["secret_cipher"].map(cipher),
      blinds: [],
    },
    {
      table: "fiscal_hardware_devices",
      idColumn: "id",
      ciphers: ["secrets_cipher"].map(cipher),
      blinds: [],
    },
    {
      table: "org_payment_methods",
      idColumn: "id",
      ciphers: ["secrets_cipher"].map(cipher),
      blinds: [],
    },
  ],
  finance: [
    {
      table: "organizations",
      idColumn: "id",
      ciphers: ["tax_id_cipher"].map(cipher),
      blinds: [
        { column: "tax_id_blind_index", fromCipher: "tax_id_cipher", label: (plain) => voenBlindLabel(plain) },
      ],
      propagate: [{ table: "network_documents", column: "issuer_tax_id_blind_index" }],
    },
    {
      table: "users",
      idColumn: "id",
      ciphers: ["full_name_cipher", "first_name_cipher", "last_name_cipher"].map(cipher),
      blinds: [],
    },
    {
      table: "employees",
      idColumn: "id",
      ciphers: ["voen_cipher"].map(cipher),
      blinds: [
        { column: "voen_blind_index", fromCipher: "voen_cipher", label: (plain) => voenBlindLabel(plain) },
      ],
    },
    {
      table: "counterparties",
      idColumn: "id",
      ciphers: ["name_cipher", "tax_id_cipher", "director_name_cipher", "fin_code_cipher"].map(cipher),
      blinds: [
        { column: "tax_id_blind_index", fromCipher: "tax_id_cipher", label: (plain) => voenBlindLabel(plain) },
        { column: "fin_code_blind_index", fromCipher: "fin_code_cipher", label: (plain) => finBlindLabel(plain) },
      ],
    },
    {
      table: "counterparty_card_requests",
      idColumn: "id",
      ciphers: ["tax_id_cipher", "name_cipher"].map(cipher),
      blinds: [
        { column: "tax_id_blind_index", fromCipher: "tax_id_cipher", label: (plain) => voenBlindLabel(plain) },
      ],
    },
  ],
  "bank-core": [
    {
      table: "bank_customers",
      idColumn: "id",
      ciphers: ["voen_cipher"].map(cipher),
      blinds: [
        {
          column: "voen_blind_index",
          plainColumn: "voen",
          fromCipher: "voen_cipher",
          label: (plain) => voenBlindLabel(plain),
        },
      ],
      extraColumns: ["voen"],
    },
  ],
  clinic: [
    {
      table: "lis_print_job",
      idColumn: "id",
      ciphers: ["payload_cipher"].map(cipher),
      blinds: [],
    },
  ],
};

type Checkpoint = Record<string, string>;

function checkpointPath(): string {
  return resolve(process.cwd(), arg("--checkpoint") ?? "tmp/pii-reencrypt-checkpoint.json");
}

function readCheckpoint(): Checkpoint {
  try {
    return JSON.parse(readFileSync(checkpointPath(), "utf8")) as Checkpoint;
  } catch {
    return {};
  }
}

function writeCheckpoint(data: Checkpoint) {
  const path = checkpointPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2));
}

async function reencryptSystemConfig(
  client: { query: (text: string, values?: unknown[]) => Promise<{ rows: Array<{ id: string; value: unknown }> }> },
  encRing: KeyRing,
  dryRun: boolean,
) {
  const counters = { scanned: 0, reencrypted: 0, alreadyCurrent: 0, decryptFailed: 0 };
  const listed = await client.query(`SELECT id, value FROM system_config`);
  for (const row of listed.rows) {
    if (typeof row.value !== "string" || !row.value.trim()) continue;
    counters.scanned += 1;
    if (isCurrentCipher(row.value, encRing)) {
      counters.alreadyCurrent += 1;
      continue;
    }
    const plain = decryptWithRing(row.value, encRing);
    if (plain === null) {
      counters.decryptFailed += 1;
      continue;
    }
    counters.reencrypted += 1;
    if (!dryRun) {
      await client.query(`UPDATE system_config SET value = to_jsonb($1::text) WHERE id = $2`, [
        encryptWithRing(plain, encRing),
        row.id,
      ]);
    }
  }
  return counters;
}

async function main() {
  const targetArg = arg("--target") ?? "all";
  const targets: Target[] =
    targetArg === "all"
      ? ["mdm", "orchestrator", "finance", "bank-core", "clinic"]
      : [targetArg as Target];
  if (targets.some((target) => !jobs[target])) {
    throw new Error("--target must be mdm, orchestrator, finance, bank-core, clinic, or all");
  }
  const batchSize = Number(arg("--batch-size") ?? "200");
  if (!Number.isFinite(batchSize) || batchSize < 1) throw new Error("--batch-size must be a positive number");
  const dryRun = hasFlag("--dry-run");
  const resume = hasFlag("--resume");
  await ensureManagedSecretsFresh();
  const encRing = ring("PII_ENCRYPTION_KEY");
  const blindRing = ring("PII_BLIND_INDEX_KEY");
  const require = createRequire(resolve(__dirname, "../era-finance-core/package.json"));
  const { Client } = require("pg") as typeof import("pg");
  const checkpoint = resume ? readCheckpoint() : {};
  const summary: TableCounters[] = [];

  for (const target of targets) {
    const client = new Client({ connectionString: databaseUrl(target) });
    await client.connect();
    try {
      for (const job of jobs[target]) {
        const key = `${target}.${job.table}`;
        if (resume && checkpoint[key] === "done") {
          process.stdout.write(`${key} resume=skip\n`);
          continue;
        }
        const stored = checkpoint[key];
        const counters = await reencryptTable(client, job, encRing, blindRing, {
          batchSize,
          dryRun,
          afterId: resume && stored && stored !== "done" ? stored : arg("--after-id") ?? null,
          onBatch: (lastId) => {
            if (dryRun || !lastId) return;
            checkpoint[key] = lastId;
            writeCheckpoint(checkpoint);
          },
        });
        summary.push(counters);
        if (!dryRun) {
          checkpoint[key] = "done";
          writeCheckpoint(checkpoint);
        }
        process.stdout.write(
          `${key} scanned=${counters.scanned} reencrypted=${counters.reencrypted} blindUpdated=${counters.blindUpdated} alreadyCurrent=${counters.alreadyCurrent} decryptFailed=${counters.decryptFailed} propagated=${counters.propagated}\n`,
        );
      }
      if (target === "orchestrator") {
        const secrets = await reencryptSystemConfig(client, encRing, dryRun);
        process.stdout.write(
          `orchestrator.system_config scanned=${secrets.scanned} reencrypted=${secrets.reencrypted} alreadyCurrent=${secrets.alreadyCurrent} decryptFailed=${secrets.decryptFailed}\n`,
        );
      }
    } finally {
      await client.end();
    }
  }
  process.stdout.write(
    `done dryRun=${dryRun} currentEnc=${encRing.currentId} currentBlind=${blindRing.currentId} tables=${summary.length}\n`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "reencrypt failed";
  process.stderr.write(`${message.replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://***")}\n`);
  process.exit(1);
});
