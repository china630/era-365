import type { Prisma } from '@prisma/client';

export type StoredFiscalMetadata = {
  longId?: string;
  shortId?: string;
  documentNumber?: string;
  shiftNumber?: string;
  intRef?: string;
};

/** Read vendor-blind metadata from a kit sale/refund/fiscalize outcome. */
export function fiscalMetadataFromOutcome(
  outcome: unknown,
): Prisma.InputJsonValue | undefined {
  if (!outcome || typeof outcome !== 'object') return undefined;
  if ('skipped' in outcome && (outcome as { skipped?: boolean }).skipped) {
    return undefined;
  }
  const meta = (outcome as { fiscalMetadata?: unknown }).fiscalMetadata;
  const parsed = parseStoredFiscalMetadata(meta);
  return parsed ? (parsed as Prisma.InputJsonValue) : undefined;
}

export function parseStoredFiscalMetadata(
  raw: unknown,
): StoredFiscalMetadata | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const out: StoredFiscalMetadata = {};
  for (const key of [
    'longId',
    'shortId',
    'documentNumber',
    'shiftNumber',
    'intRef',
  ] as const) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) out[key] = value.trim();
    else if (typeof value === 'number' && Number.isFinite(value)) {
      out[key] = String(value);
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}
