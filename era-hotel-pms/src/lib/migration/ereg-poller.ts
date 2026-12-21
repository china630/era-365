/**
 * Read-only poll of the portal list. Never calls sign-in, captcha, or 2FA.
 * Status history is ours: the portal has no webhooks and no history.
 */

import { funnelFromPortalCode, type EregFunnelStatus } from "@/lib/migration/ereg-funnel";
import {
  parseBildiris,
  parsePortalIndexHtml,
  type EregPortalListClient,
  type PortalListRow,
} from "@/lib/migration/ereg-list-html";

export type LocalPortalApp = {
  id: string;
  eregStatus: EregFunnelStatus;
  portalStatusCode: number | null;
  portalAppNumber: string | null;
  portalRegistrationId: string | null;
  documentNumber: string | null;
  rejectionReason: string | null;
};

export type StatusHistoryDraft = {
  registrationId: string;
  fromStatus: EregFunnelStatus | null;
  toStatus: EregFunnelStatus;
  fromPortalCode: number | null;
  toPortalCode: number | null;
  seenAt: string;
  rejectionReason: string | null;
  raw: Record<string, string>;
};

export type PollSkipReason = "outside-window" | "interval" | "session-expired" | "transport";

export type PollOutcome =
  | { kind: "skipped"; reason: PollSkipReason; changes: [] }
  | { kind: "polled"; changes: StatusHistoryDraft[]; seen: number; unmatched: number };

function norm(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase();
}

function matchLocal(row: PortalListRow, locals: readonly LocalPortalApp[]): LocalPortalApp | null {
  const app = norm(row.appNumber);
  const reg = norm(row.registrationId);
  const doc = norm(row.document);
  return (
    locals.find((local) => app && norm(local.portalAppNumber) === app) ??
    locals.find((local) => reg && norm(local.portalRegistrationId) === reg) ??
    locals.find((local) => doc && norm(local.documentNumber) === doc) ??
    null
  );
}

export function diffPortalList(input: {
  locals: readonly LocalPortalApp[];
  rows: readonly PortalListRow[];
  seenAt: string;
  detailNoticeByApp?: ReadonlyMap<string, string | null>;
}): { changes: StatusHistoryDraft[]; unmatched: number } {
  const changes: StatusHistoryDraft[] = [];
  let unmatched = 0;
  for (const row of input.rows) {
    if (row.statusCode == null) continue;
    const local = matchLocal(row, input.locals);
    if (!local) {
      unmatched += 1;
      continue;
    }
    const detail = row.appNumber ? input.detailNoticeByApp?.get(row.appNumber) ?? null : null;
    const reason = row.statusCode === 4 ? row.notice ?? detail ?? null : null;
    const next = funnelFromPortalCode(row.statusCode, local.eregStatus);
    const reasonChanged = row.statusCode === 4 && reason !== (local.rejectionReason ?? null);
    const changed =
      next !== local.eregStatus ||
      row.statusCode !== local.portalStatusCode ||
      reasonChanged;
    if (!changed) continue;
    changes.push({
      registrationId: local.id,
      fromStatus: local.eregStatus,
      toStatus: next,
      fromPortalCode: local.portalStatusCode,
      toPortalCode: row.statusCode,
      seenAt: input.seenAt,
      rejectionReason: reason,
      raw: row.raw,
    });
  }
  return { changes, unmatched };
}

function intervalElapsed(lastPollAt: Date | null, now: Date, intervalMinutes: number): boolean {
  if (!lastPollAt) return true;
  const wait = Math.max(1, intervalMinutes) * 60_000;
  return now.getTime() - lastPollAt.getTime() >= wait;
}

/**
 * Poll only inside the saved GMS window and only with a live manual session.
 * `force` skips the interval, not the window and not the session check.
 */
export async function pollPortalList(input: {
  now: Date;
  windowOpen: boolean;
  signedIn: boolean;
  lastPollAt: Date | null;
  intervalMinutes: number;
  force: boolean;
  page?: number;
  pageSize: number;
  client: EregPortalListClient;
  locals: readonly LocalPortalApp[];
}): Promise<PollOutcome> {
  if (!input.windowOpen) return { kind: "skipped", reason: "outside-window", changes: [] };
  if (!input.signedIn) return { kind: "skipped", reason: "session-expired", changes: [] };
  if (!input.force && !intervalElapsed(input.lastPollAt, input.now, input.intervalMinutes)) {
    return { kind: "skipped", reason: "interval", changes: [] };
  }
  const page = await input.client.fetchIndex({ page: input.page ?? 1, pageSize: input.pageSize });
  if (!page.ok) return { kind: "skipped", reason: page.reason, changes: [] };
  const rows = parsePortalIndexHtml(page.html);
  const detailNoticeByApp = new Map<string, string | null>();
  for (const row of rows) {
    if (row.statusCode !== 4 || row.notice || !row.appNumber) continue;
    const detail = await input.client.fetchDetail(row.appNumber);
    if (!detail.ok) continue;
    detailNoticeByApp.set(row.appNumber, parseBildiris(detail.html));
  }
  const diff = diffPortalList({
    locals: input.locals,
    rows,
    seenAt: input.now.toISOString(),
    detailNoticeByApp,
  });
  return { kind: "polled", changes: diff.changes, seen: rows.length, unmatched: diff.unmatched };
}
