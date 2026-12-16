import { AsyncLocalStorage } from "node:async_hooks";
import { Prisma, PrismaClient } from "@prisma/client";
import {
  asSatellitePrisma,
  createSatelliteTenantExtension,
  type SatellitePrisma,
} from "@era/satellite-kit/tenancy";

type AppPrisma = SatellitePrisma<PrismaClient>;

type TxStore = {
  tx: Prisma.TransactionClient;
  episodeId: string;
};

const globalForPrisma = globalThis as unknown as {
  prismaRoot?: AppPrisma;
  prisma?: AppPrisma;
};

function createClient(): AppPrisma {
  const base = new PrismaClient();
  return asSatellitePrisma(
    base.$extends(createSatelliteTenantExtension(Prisma as never) as never) as unknown as PrismaClient,
  );
}

/** ALS for one interactive transaction. Model calls on `prisma` join it. */
export const episodeTxStore = new AsyncLocalStorage<TxStore>();

export function episodeWriteContext(): TxStore | null {
  return episodeTxStore.getStore() ?? null;
}

function bindClient(root: AppPrisma): AppPrisma {
  return new Proxy(root, {
    get(target, prop, receiver) {
      const active = episodeTxStore.getStore()?.tx as object | undefined;
      const source = (active ?? target) as object;
      if (prop === "$transaction") {
        return async (...args: unknown[]) => {
          const current = episodeTxStore.getStore();
          if (current && typeof args[0] === "function") {
            return (args[0] as (tx: Prisma.TransactionClient) => Promise<unknown>)(current.tx);
          }
          if (current && Array.isArray(args[0])) {
            const results: unknown[] = [];
            for (const op of args[0] as Array<PromiseLike<unknown>>) {
              results.push(await op);
            }
            return results;
          }
          const fn = Reflect.get(source, prop, source) as (...inner: unknown[]) => unknown;
          return fn.apply(source, args);
        };
      }
      const value = Reflect.get(source, prop, source === target ? receiver : source);
      if (typeof value === "function") return value.bind(source);
      return value;
    },
  }) as AppPrisma;
}

export const prismaRoot: AppPrisma = globalForPrisma.prismaRoot ?? createClient();

export const prisma: AppPrisma = globalForPrisma.prisma ?? bindClient(prismaRoot);

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaRoot = prismaRoot;
  globalForPrisma.prisma = prisma;
}
