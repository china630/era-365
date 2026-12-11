import { PrismaClient } from '@prisma/client';
import { runWithSatelliteTenant } from '@era/satellite-kit';
import { drainHotelWebhooksForOrg } from './drain';

let draining = false;
let timer: ReturnType<typeof setInterval> | undefined;
let discoverPrisma: PrismaClient | undefined;

function discover(): PrismaClient {
  if (!discoverPrisma) discoverPrisma = new PrismaClient({ log: ['error'] });
  return discoverPrisma;
}

/** Orgs with a due webhook. Empty is a quiet no-op. */
export async function resolveWebhookDrainOrgIds(): Promise<string[]> {
  try {
    const rows = await discover().hotelWebhookDelivery.findMany({
      where: { status: { in: ['PENDING', 'FAILED'] }, nextAttemptAt: { lte: new Date() } },
      select: { organizationId: true },
      distinct: ['organizationId'],
      take: 100,
    });
    return [...new Set(rows.map((row) => row.organizationId.trim()).filter(Boolean))];
  } catch {
    return [];
  }
}

export async function drainHotelWebhooksAllDue(): Promise<number> {
  if (draining) return 0;
  draining = true;
  let drained = 0;
  try {
    const orgIds = await resolveWebhookDrainOrgIds();
    for (const organizationId of orgIds) {
      const part = await runWithSatelliteTenant({ organizationId }, () => drainHotelWebhooksForOrg());
      drained += part.drained;
    }
    return drained;
  } finally {
    draining = false;
  }
}

export function startHotelWebhookDrainSchedule(): void {
  if (timer) return;
  timer = setInterval(() => {
    void drainHotelWebhooksAllDue().catch((err) => {
      const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : 'error';
      console.error('[hotel-pms] webhook drain failed', code);
    });
  }, 20_000);
  if (typeof timer.unref === 'function') timer.unref();
}
