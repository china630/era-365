import { prisma } from '@/lib/prisma';
import { enterRequestTenant, requestOrganizationId } from '@/lib/request-organization';
import { logSyncError } from '@/lib/services/channel.service';
import { fetchChannexClientConfig } from '@era/satellite-kit';
import { getChannelManagerBinding } from '@/lib/channel/channel-manager-binding.service';
import type { AvailabilityPushRow } from '@/lib/channel/adapters/types';
import {
  allowAriForBinding,
  isChannexUuid,
  postAvailability,
  postRestrictions,
  CHANNEX_AVAIL_CALLS_PER_MIN,
  CHANNEX_RESTRICTION_CALLS_PER_MIN,
} from '@/lib/channel/channex-api';
import {
  canonicalizeAriRows,
  hashAriPayload,
  splitAriJobs,
  softCapWarnings,
  type AriJobKind,
} from '@/lib/channel/channel-ari-payload';

export {
  CHANNEX_SOFT_ROOM_TYPE_CAP,
  CHANNEX_SOFT_RATE_PLAN_CAP,
  canonicalizeAriRows,
  hashAriPayload,
  splitAriJobs,
  softCapWarnings,
} from '@/lib/channel/channel-ari-payload';
export type { AriJobKind } from '@/lib/channel/channel-ari-payload';

const STALE_PROCESSING_MS = 10 * 60_000;
export const ARI_MAX_ATTEMPTS = 5;

/** 30s, 60s, 120s… capped at 15 minutes. `attempt` is the post-increment count. */
export function ariBackoffMs(attempt: number): number {
  return Math.min(15 * 60_000, 30_000 * 2 ** Math.max(0, attempt - 1));
}

async function enqueueKind(kind: AriJobKind, rows: AvailabilityPushRow[]) {
  if (!rows.length) return null;
  const orgId = requestOrganizationId();
  const payloadHash = hashAriPayload(kind, rows);
  const existing = await prisma.channelAriJob.findFirst({
    where: {
      organizationId: orgId,
      kind,
      payloadHash,
      status: { in: ['PENDING', 'PROCESSING'] },
    },
  });
  if (existing) return existing;

  const payloadJson = JSON.stringify({ kind, rows: canonicalizeAriRows(rows) });
  return prisma.channelAriJob.create({
    data: {
      organizationId: orgId,
      kind,
      payloadHash,
      payloadJson,
      status: 'PENDING',
    },
  });
}

export async function enqueueAriPush(rows: AvailabilityPushRow[]) {
  const warnings = softCapWarnings(rows);
  if (warnings.length) {
    console.warn('[channex] soft cap', warnings.join('; '));
  }
  const split = splitAriJobs(rows);
  const availability = await enqueueKind('AVAILABILITY', split.availability);
  const restrictions = await enqueueKind('RESTRICTIONS', split.restrictions);
  return { availability, restrictions, warnings };
}

export async function countPendingAriJobs(organizationId?: string) {
  const orgId = organizationId ?? requestOrganizationId();
  return prisma.channelAriJob.count({
    where: { organizationId: orgId, status: { in: ['PENDING', 'PROCESSING'] } },
  });
}

export async function ariQueueHealth(organizationId?: string) {
  const orgId = organizationId ?? requestOrganizationId();
  const [pendingAriJobs, failedAriJobs, recentAriErrors] = await Promise.all([
    prisma.channelAriJob.count({
      where: { organizationId: orgId, status: { in: ['PENDING', 'PROCESSING'] } },
    }),
    prisma.channelAriJob.count({
      where: { organizationId: orgId, status: 'FAILED' },
    }),
    prisma.channelAriJob.findMany({
      where: { organizationId: orgId, status: 'FAILED' },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      select: { id: true, kind: true, lastError: true, attempts: true, updatedAt: true },
    }),
  ]);
  return { pendingAriJobs, failedAriJobs, recentAriErrors };
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

async function reclaimStaleProcessing(organizationId: string) {
  const cutoff = new Date(Date.now() - STALE_PROCESSING_MS);
  await prisma.channelAriJob.updateMany({
    where: {
      organizationId,
      status: 'PROCESSING',
      processingStartedAt: { lt: cutoff },
    },
    data: { status: 'PENDING', lastError: 'stale PROCESSING reclaimed' },
  });
}

function channexWarnings(json: unknown): string[] {
  if (!json || typeof json !== 'object') return [];
  const meta = (json as { meta?: { warnings?: unknown[] } }).meta;
  if (!Array.isArray(meta?.warnings) || meta.warnings.length === 0) return [];
  return meta.warnings.map((w) => JSON.stringify(w).slice(0, 200));
}

/**
 * Drain ARI: POST /availability (room_type_id) and POST /restrictions (rate_plan_id).
 * Budget: 10 + 10 calls/min/property (Channex Channel API).
 */
async function settleAriFailure(
  job: { id: string; kind: string },
  nextAttempt: number,
  message: string,
  notBefore: Date,
) {
  const failed = nextAttempt >= ARI_MAX_ATTEMPTS;
  await prisma.channelAriJob.update({
    where: { id: job.id },
    data: {
      status: failed ? 'FAILED' : 'PENDING',
      lastError: message.slice(0, 500),
      notBefore,
      processingStartedAt: null,
    },
  });
  if (failed) {
    try {
      await logSyncError({
        otaReference: job.id,
        errorMessage: `ARI ${job.kind} failed after ${nextAttempt} attempts: ${message}`.slice(0, 500),
      });
    } catch (logErr) {
      console.error('[channex] ARI failure journal write failed', logErr);
    }
  }
}

export async function drainAriQueueForOrg(organizationId: string, maxJobs = 10) {
  enterRequestTenant(organizationId);
  const binding = await getChannelManagerBinding(organizationId);
  if (!binding || binding.provider !== 'channex' || !binding.channexPropertyId) {
    return { drained: 0, skipped: true as const, reason: 'no_channex_binding' };
  }

  const client = await fetchChannexClientConfig();
  const allow = allowAriForBinding({ live: binding.live, client });
  if (allow !== 'ok') {
    return { drained: 0, skipped: true as const, reason: allow };
  }

  await reclaimStaleProcessing(organizationId);

  const now = new Date();
  const jobs = await prisma.channelAriJob.findMany({
    where: {
      organizationId,
      status: 'PENDING',
      notBefore: { lte: now },
    },
    orderBy: { createdAt: 'asc' },
    take: maxJobs,
  });

  let drained = 0;
  let availCalls = 0;
  let restrictionCalls = 0;
  const propertyId = binding.channexPropertyId;

  for (const job of jobs) {
    const kind = (job.kind as AriJobKind) || 'AVAILABILITY';
    if (kind === 'AVAILABILITY' && availCalls >= CHANNEX_AVAIL_CALLS_PER_MIN) continue;
    if (kind === 'RESTRICTIONS' && restrictionCalls >= CHANNEX_RESTRICTION_CALLS_PER_MIN) {
      continue;
    }

    await prisma.channelAriJob.update({
      where: { id: job.id },
      data: {
        status: 'PROCESSING',
        attempts: { increment: 1 },
        processingStartedAt: new Date(),
      },
    });
    const nextAttempt = job.attempts + 1;

    try {
      const payload = JSON.parse(job.payloadJson) as { rows: AvailabilityPushRow[] };
      const rows = payload.rows ?? [];
      const result =
        kind === 'RESTRICTIONS'
          ? await postRestrictions(
              client,
              rows
                .filter((r) => isChannexUuid(r.otaRateCode))
                .map((r) => ({
                  property_id: propertyId,
                  rate_plan_id: r.otaRateCode,
                  date: r.date,
                  rate: r.price != null ? String(Number(r.price).toFixed(2)) : undefined,
                  stop_sell: Boolean(r.stopSell || r.available <= 0),
                })),
            )
          : await postAvailability(
              client,
              rows
                .filter((r) => isChannexUuid(r.otaRoomCode))
                .map((r) => ({
                  property_id: propertyId,
                  room_type_id: r.otaRoomCode,
                  date: r.date,
                  availability: r.stopSell ? 0 : Math.max(0, r.available),
                })),
            );

      if (kind === 'RESTRICTIONS') restrictionCalls += 1;
      else availCalls += 1;

      if (result.status === 429) {
        await settleAriFailure(
          job,
          nextAttempt,
          '429 rate limited',
          new Date(Date.now() + (result.retryAfterMs ?? 60_000)),
        );
        await sleep(250);
        continue;
      }

      if (!result.ok) {
        await settleAriFailure(
          job,
          nextAttempt,
          `Channex ${result.status}: ${result.text.slice(0, 500)}`,
          new Date(Date.now() + ariBackoffMs(nextAttempt)),
        );
        continue;
      }

      const warn = channexWarnings(result.json);
      await prisma.channelAriJob.update({
        where: { id: job.id },
        data: {
          status: 'DONE',
          lastError: warn.length ? `warnings: ${warn.join('; ')}` : null,
          processingStartedAt: null,
        },
      });
      drained += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'ARI drain failed';
      await settleAriFailure(
        job,
        nextAttempt,
        message,
        new Date(Date.now() + ariBackoffMs(nextAttempt)),
      );
    }
  }

  return {
    drained,
    skipped: false as const,
    calls: availCalls + restrictionCalls,
    availCalls,
    restrictionCalls,
  };
}
