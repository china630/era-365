import type { PacketMeta, UnmatchedRow } from '../../bindings/era/lab-connector/internal/core/capture';
import type { IncomingRow, IncomingStatus } from '../screens/IncomingScreen';

const OPERATOR_UNMATCHED = new Set([
  'no_id',
  'bad_id',
  'bad_format',
  'no_codes',
  'rejected_code',
  'unknown_test',
  'crc_bad',
]);

export function isOperatorUnmatchedReason(reason: string | undefined | null): boolean {
  return OPERATOR_UNMATCHED.has(String(reason || '').trim());
}

/** Operator note, otherwise the instrument sample reference. Same rule as the server sampleKey. */
export function packetSampleKey(p: { notes?: { sampleId?: string } | null; sampleRef?: string | null }): string {
  const note = (p.notes?.sampleId || '').trim();
  if (note) return note;
  return (p.sampleRef || '').trim();
}

function inferStatusFromUnmatched(u: UnmatchedRow): IncomingStatus {
  if (u.autoArchived || u.status === 'archived' || u.closeReason === 'moved_to_board') return 'archive';
  if (u.closeReason && u.closeReason !== 'moved_to_board') return 'archive';
  if (u.deliveredEra) return 'sent';
  if (!isOperatorUnmatchedReason(u.reason)) return 'buffer';
  return 'unmatched';
}

function previewFromUnmatched(u: UnmatchedRow, testsLabel: string): string {
  const parts: string[] = [];
  if (u.rawName) parts.push(u.rawName);
  if (u.count > 0) parts.push(`${u.count} ${testsLabel}`);
  return parts.join(' · ') || u.reason || '—';
}

function mapUnmatched(u: UnmatchedRow, testsLabel: string): IncomingRow {
  const pid = u.pidCurrent || u.patientRaw || '';
  return {
    id: u.itemId || u.packetId,
    packetId: u.packetId,
    receivedAt: u.receivedAt,
    device: u.device,
    deviceDisplayName: u.device,
    patientId: pid,
    patientRaw: u.patientRaw,
    sampleKey: ((u as UnmatchedRow & { sampleKey?: string }).sampleKey || '').trim(),
    status: inferStatusFromUnmatched(u),
    preview: previewFromUnmatched(u, testsLabel),
    pipeline: {
      receivedAt: u.receivedAt,
      parsedAt: u.receivedAt,
      stopReason: u.reason,
    },
  };
}

export type OutboxDelivery = {
  id?: string;
  packetId?: string;
  status?: string;
  serverState?: string;
  createdAt?: string;
  deliveredAt?: string;
  labOrderId?: string;
};

function deliveryFor(packetId: string, deliveries: OutboxDelivery[]): OutboxDelivery | undefined {
  return deliveries.find((d) => (d.packetId && d.packetId === packetId) || d.id === packetId);
}

function applyDelivery(row: IncomingRow, delivery: OutboxDelivery | undefined): IncomingRow {
  if (row.status === 'unmatched' || row.status === 'archive' || row.status === 'recalled') return row;
  const pipeline = { ...(row.pipeline || {}) };
  if (!delivery) {
    if (row.status === 'buffer') return { ...row, status: 'pending', pipeline };
    return { ...row, pipeline };
  }
  const state = String(delivery.serverState || '').toUpperCase();
  const status = String(delivery.status || '').toUpperCase();
  const onOrder = state === 'APPLIED' || state === 'APPLIED_PARTIAL';
  const inBuffer =
    state === 'BUFFERED' ||
    (status === 'DELIVERED' && !onOrder && state !== 'HELD');
  if (onOrder) {
    pipeline.bufferAt = delivery.createdAt || delivery.deliveredAt;
    pipeline.orderAt = delivery.deliveredAt || delivery.createdAt;
    return { ...row, status: 'sent', pipeline };
  }
  if (inBuffer) {
    pipeline.bufferAt = delivery.deliveredAt || delivery.createdAt;
    return { ...row, status: 'buffer', pipeline };
  }
  if (row.status === 'buffer') return { ...row, status: 'pending', pipeline };
  return { ...row, pipeline };
}

function mapPacket(p: PacketMeta): IncomingRow | null {
  // A Finecare resend is stored for the journal and ACKed again, but it is
  // the same result. Gələnlər keeps the first row.
  if (p.dup) return null;
  if (p.kind && p.kind !== 'result' && p.kind !== '') return null;
  const pid = p.patientId || p.patientRaw || p.notes?.patientId || '';
  let status: IncomingStatus = 'pending';
  if (p.idStatus === 'bad' || isOperatorUnmatchedReason(p.idReason)) status = 'unmatched';
  else if (!p.complete) status = 'pending';
  const previewParts = [p.notes?.testName, p.notes?.screenValue].filter(Boolean);
  return {
    id: p.id,
    packetId: p.id,
    receivedAt: p.receivedAt,
    device: p.device || p.listener,
    deviceDisplayName: p.device || p.listener,
    patientId: pid,
    patientRaw: p.patientRaw,
    sampleKey: packetSampleKey(p),
    idReason: p.idReason,
    status,
    preview: previewParts.join(' · ') || (p.complete ? 'OK' : '…'),
    pipeline: {
      receivedAt: p.receivedAt,
      parsedAt: p.receivedAt,
    },
  };
}

/** Merge unmatched queue rows with capture packets; one row per packetId (unmatched wins fields). */
export function mergeRows(
  unmatched: UnmatchedRow[],
  packets: PacketMeta[],
  testsLabel: string,
  deliveries: OutboxDelivery[] = [],
): IncomingRow[] {
  const byPacket = new Map<string, IncomingRow>();
  for (const p of packets) {
    const row = mapPacket(p);
    if (row) byPacket.set(row.packetId, row);
  }
  for (const u of unmatched) {
    const row = mapUnmatched(u, testsLabel);
    const existing = byPacket.get(row.packetId);
    if (existing) {
      byPacket.set(row.packetId, {
        ...existing,
        ...row,
        sampleKey: row.sampleKey || existing.sampleKey,
        preview: row.preview || existing.preview,
        pipeline: { ...existing.pipeline, ...row.pipeline },
      });
    } else {
      byPacket.set(row.packetId, row);
    }
  }
  return [...byPacket.values()]
    .map((row) => applyDelivery(row, deliveryFor(row.packetId, deliveries)))
    .sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime());
}