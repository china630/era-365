import { AsyncLocalStorage } from "node:async_hooks";
import type { Prisma } from "@prisma/client";
import { episodeTxStore, episodeWriteContext, prismaRoot } from "@/lib/prisma";

/** Test hook: runs after the episode lock is held and before the write body. */
export const episodeLockProbe: { afterLock: null | (() => Promise<void>) } = {
  afterLock: null,
};

const TX_OPTIONS = { timeout: 90_000, maxWait: 20_000 } as const;

async function lockEpisode(tx: Prisma.TransactionClient, episodeId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('era-clinic-episode'), hashtext(${episodeId}))`;
  await tx.$queryRaw`SELECT id FROM "ClinicalEpisode" WHERE id = ${episodeId} FOR UPDATE`;
}

/**
 * One interactive transaction plus an episode advisory lock.
 * Re-entrant: a commit that calls assign, adjust, and extras stays one transaction.
 * `prisma.*` inside the callback uses the transaction client (see prisma.ts).
 */
const writeDepth = new AsyncLocalStorage<number>();

/** True when this call is already inside an episode write transaction. */
export function inEpisodeWrite(): boolean {
  if ((writeDepth.getStore() ?? 0) > 0) return true;
  if (typeof episodeWriteContext !== "function") return false;
  return episodeWriteContext() != null;
}

export async function withEpisodeWriteLock<T>(episodeId: string, fn: () => Promise<T>): Promise<T> {
  if ((writeDepth.getStore() ?? 0) > 0) return fn();
  return writeDepth.run(1, async () => {
    const realTx =
      typeof episodeWriteContext === "function" && typeof prismaRoot?.$transaction === "function";
    if (!realTx) return fn();
    const current = episodeWriteContext();
    if (current) {
      if (current.episodeId !== episodeId) await lockEpisode(current.tx, episodeId);
      return fn();
    }
    return prismaRoot.$transaction(async (tx) => {
      const client = tx as unknown as Prisma.TransactionClient;
      await lockEpisode(client, episodeId);
      return episodeTxStore.run({ tx: client, episodeId }, async () => {
        if (episodeLockProbe.afterLock) await episodeLockProbe.afterLock();
        return fn();
      });
    }, TX_OPTIONS);
  });
}
