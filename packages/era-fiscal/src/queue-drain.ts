import { getDeviceDirectory } from "./device-directory";
import { resolveFiscalDriverByProvider } from "./drivers/registry";
import { drainWaitingSalesForDevice } from "./queued-sale";
import { getFiscalSaleQueueStore } from "./sale-queue";

let draining = false;
let timer: ReturnType<typeof setInterval> | undefined;

export type FiscalSaleQueueDrainContext = {
  runInOrganization: <T>(organizationId: string, fn: () => Promise<T>) => Promise<T>;
};

let drainContext: FiscalSaleQueueDrainContext | undefined;

export function setFiscalSaleQueueDrainContextForTests(
  ctx: FiscalSaleQueueDrainContext | undefined,
): void {
  drainContext = ctx;
}

async function drainDeviceBacklog(
  organizationId: string,
  fiscalDeviceId: string,
): Promise<number> {
  const store = getFiscalSaleQueueStore();
  if (!store) return 0;
  const rows = await store.listBacklogForDevice(fiscalDeviceId);
  if (!rows.length) return 0;
  const directory = getDeviceDirectory();
  const device = directory.get(organizationId, fiscalDeviceId);
  if (!device || device.status !== "active") return 0;
  const driver = resolveFiscalDriverByProvider(device.providerId, device);
  await drainWaitingSalesForDevice(fiscalDeviceId, driver);
  return rows.length;
}

/**
 * Drain durable fiscal backlog for every device that has PENDING or WAITING_REGISTER rows.
 * Does not require a new guest sale.
 */
export async function drainAllFiscalSaleQueueBacklog(): Promise<number> {
  const store = getFiscalSaleQueueStore();
  if (!store) return 0;
  if (draining) return 0;
  draining = true;
  let touched = 0;
  try {
    const targets = await store.listBacklogDrainTargets();
    if (!targets.length) return 0;
    const runInOrg = drainContext?.runInOrganization;
    for (const { organizationId, fiscalDeviceId } of targets) {
      const work = () => drainDeviceBacklog(organizationId, fiscalDeviceId);
      if (runInOrg) {
        touched += await runInOrg(organizationId, work);
      } else {
        touched += await work();
      }
    }
    return touched;
  } finally {
    draining = false;
  }
}

export function startFiscalSaleQueueBackgroundDrain(options?: {
  intervalMs?: number;
  drainContext?: FiscalSaleQueueDrainContext;
}): void {
  if (options?.drainContext) {
    drainContext = options.drainContext;
  }
  if (timer) return;
  const intervalMs = options?.intervalMs ?? 20_000;
  timer = setInterval(() => {
    void drainAllFiscalSaleQueueBacklog().catch((err) =>
      console.error("[era-fiscal] fiscal sale queue drain failed", err),
    );
  }, intervalMs);
  if (typeof timer.unref === "function") timer.unref();
}

export function stopFiscalSaleQueueBackgroundDrainForTests(): void {
  if (timer) clearInterval(timer);
  timer = undefined;
  draining = false;
  drainContext = undefined;
}