import { getDeviceDirectory } from "./device-directory";
import { resolveFiscalDriverByProvider } from "./drivers/registry";
import { drainWaitingSalesForDevice } from "./queued-sale";
import { getFiscalSaleQueueStore } from "./sale-queue";

let draining = false;
let timer: ReturnType<typeof setInterval> | undefined;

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
    const directory = getDeviceDirectory();
    const deviceIds = await store.listDevicesWithBacklog();
    for (const fiscalDeviceId of deviceIds) {
      const rows = await store.listBacklogForDevice(fiscalDeviceId);
      if (!rows.length) continue;
      const orgId = rows[0]?.organizationId;
      if (!orgId) continue;
      const device = directory.get(orgId, fiscalDeviceId);
      if (!device || device.status !== "active") continue;
      const driver = resolveFiscalDriverByProvider(device.providerId, device);
      await drainWaitingSalesForDevice(fiscalDeviceId, driver);
      touched += rows.length;
    }
    return touched;
  } finally {
    draining = false;
  }
}

export function startFiscalSaleQueueBackgroundDrain(options?: {
  intervalMs?: number;
}): void {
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
}