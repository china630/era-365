import { PrismaClient } from "@prisma/client";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import { drainAriQueueForOrg } from "@/lib/channel/channel-ari-queue.service";

let draining = false;
let timer: ReturnType<typeof setInterval> | undefined;

/** Bare client — tenant extension throws on SHARED before a request binds an org. */
let discoverPrisma: PrismaClient | undefined;

function ariDiscoverPrisma(): PrismaClient {
  if (!discoverPrisma) {
    discoverPrisma = new PrismaClient({ log: ["error"] });
  }
  return discoverPrisma;
}

/** Orgs with queued ARI. Empty result is a quiet no-op (no pool lookup). */
export async function resolveAriDrainOrgIds(): Promise<string[]> {
  const rows = await ariDiscoverPrisma().channelAriJob.findMany({
    where: { status: { in: ["PENDING", "PROCESSING"] } },
    select: { organizationId: true },
    distinct: ["organizationId"],
    take: 100,
  });
  return [...new Set(rows.map((r) => r.organizationId.trim()).filter(Boolean))];
}

/**
 * Drain due ChannelAriJob rows. Overlapping ticks no-op.
 * SHARED: each org runs under its own tenant ALS.
 */
export async function drainAriQueueAllDue(): Promise<number> {
  if (draining) return 0;
  draining = true;
  let drained = 0;
  try {
    const orgIds = await resolveAriDrainOrgIds();
    if (!orgIds.length) return 0;
    for (const organizationId of orgIds) {
      const part = await runWithSatelliteTenant({ organizationId }, () =>
        drainAriQueueForOrg(organizationId),
      );
      drained += part.drained;
    }
    return drained;
  } finally {
    draining = false;
  }
}

export function startChannelAriDrainSchedule(): void {
  if (timer) return;
  timer = setInterval(() => {
    void drainAriQueueAllDue().catch((err) =>
      console.error("[hotel-pms] channel ARI drain failed", err),
    );
  }, 20_000);
  if (typeof timer.unref === "function") timer.unref();
}
