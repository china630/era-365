import { planRowReencrypt, type BlindColumn, type CipherColumn, type RowPlan } from "./pii-reencrypt";
import type { KeyRing } from "./pii-keyring";

const IDENT = /^[a-z_][a-z0-9_]*$/;

export type SqlClient = {
  query<T = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: T[]; rowCount?: number | null }>;
};

export type PropagateBlind = {
  table: string;
  column: string;
};

export type TableJob = {
  table: string;
  idColumn: string;
  ciphers: CipherColumn[];
  blinds: BlindColumn[];
  /** Extra columns the blind label function reads (type, issuing_country, nationality). */
  extraColumns?: string[];
  propagate?: PropagateBlind[];
};

export type TableCounters = {
  table: string;
  scanned: number;
  alreadyCurrent: number;
  reencrypted: number;
  blindUpdated: number;
  propagated: number;
  decryptFailed: number;
  batches: number;
};

export type ReencryptOptions = {
  batchSize: number;
  dryRun: boolean;
  afterId?: string | null;
  onBatch?: (lastId: string) => void;
};

function quoteIdent(name: string): string {
  if (!IDENT.test(name)) {
    throw new Error(`Refusing unsafe SQL identifier "${name}"`);
  }
  return `"${name}"`;
}

function selectList(job: TableJob): string {
  const cols = new Set<string>([job.idColumn]);
  for (const field of job.ciphers) cols.add(field.column);
  for (const field of job.blinds) {
    cols.add(field.column);
    if (field.plainColumn) cols.add(field.plainColumn);
    if (field.fromCipher) cols.add(field.fromCipher);
  }
  for (const extra of job.extraColumns ?? []) cols.add(extra);
  return [...cols].map(quoteIdent).join(", ");
}

export async function reencryptTable(
  db: SqlClient,
  job: TableJob,
  encRing: KeyRing,
  blindRing: KeyRing,
  opts: ReencryptOptions,
): Promise<TableCounters> {
  const counters: TableCounters = {
    table: job.table,
    scanned: 0,
    alreadyCurrent: 0,
    reencrypted: 0,
    blindUpdated: 0,
    propagated: 0,
    decryptFailed: 0,
    batches: 0,
  };
  const table = quoteIdent(job.table);
  const idCol = quoteIdent(job.idColumn);
  let afterId = opts.afterId ?? null;
  const batchSize = Math.max(1, Math.min(opts.batchSize, 5000));

  for (;;) {
    const params: unknown[] = [];
    let where = "";
    if (afterId) {
      params.push(afterId);
      where = `WHERE ${idCol} > $1`;
    }
    params.push(batchSize);
    const limitParam = `$${params.length}`;
    const listed = await db.query<Record<string, unknown>>(
      `SELECT ${selectList(job)} FROM ${table} ${where} ORDER BY ${idCol} ASC LIMIT ${limitParam}`,
      params,
    );
    if (listed.rows.length === 0) break;
    counters.batches += 1;
    for (const row of listed.rows) {
      counters.scanned += 1;
      const id = String(row[job.idColumn] ?? "");
      afterId = id;
      const plan: RowPlan = planRowReencrypt(row, job.ciphers, job.blinds, encRing, blindRing);
      if (plan.decryptFailed.length > 0) counters.decryptFailed += plan.decryptFailed.length;
      const keys = Object.keys(plan.updates);
      if (keys.length === 0) {
        if (plan.decryptFailed.length === 0) counters.alreadyCurrent += 1;
        continue;
      }
      counters.reencrypted += plan.cipherRewritten > 0 ? 1 : 0;
      counters.blindUpdated += plan.blindRewritten > 0 ? 1 : 0;
      if (opts.dryRun) continue;
      const sets: string[] = [];
      const values: unknown[] = [];
      for (const key of keys) {
        values.push(plan.updates[key]);
        sets.push(`${quoteIdent(key)} = $${values.length}`);
      }
      values.push(id);
      try {
        await db.query(
          `UPDATE ${table} SET ${sets.join(", ")} WHERE ${idCol} = $${values.length}`,
          values,
        );
      } catch {
        counters.decryptFailed += 1;
        continue;
      }
      for (const field of job.blinds) {
        const next = plan.updates[field.column];
        const prev = typeof row[field.column] === "string" ? row[field.column] : null;
        if (!next || !prev || prev === next) continue;
        for (const target of job.propagate ?? []) {
          const updated = await db.query(
            `UPDATE ${quoteIdent(target.table)} SET ${quoteIdent(target.column)} = $1 WHERE ${quoteIdent(target.column)} = $2`,
            [next, prev],
          );
          counters.propagated += updated.rowCount ?? 0;
        }
      }
    }
    opts.onBatch?.(afterId ?? "");
    if (listed.rows.length < batchSize) break;
  }
  return counters;
}
