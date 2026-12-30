import { getDeviceDirectory } from "./device-directory";
import { resolveFiscalDriverByProvider } from "./drivers/registry";
import { drainWaitingSalesForDevice } from "./queued-sale";
import { getFiscalSaleQueueStore } from "./sale-queue";

let draining = false;
let timer: ReturnType<typeof setInterval> | undefined;

export type FiscalSaleQueueDrainOrgFailure = {
  organizationId: string;
  reason: string;
};

export type FiscalSaleQueueDrainContext = {
  runInOrganization: <T>(organizationId: string, fn: () => Promise<T>) => Promise<T>;
  /** Once per tick. Registry failure / empty → caller must not fall back to env or unfiltered DB. */
  listOrganizationIds: () => Promise<string[]>;
};

export type FiscalSaleQueueDrainSummary = {
  touched: number;
  orgFailures: FiscalSaleQueueDrainOrgFailure[];
};

let drainContext: FiscalSaleQueueDrainContext | undefined;
let lastDrainSummary: FiscalSaleQueueDrainSummary = { touched: 0, orgFailures: [] };

export function setFiscalSaleQueueDrainContextForTests(
  ctx: FiscalSaleQueueDrainContext | undefined,
): void {
  drainContext = ctx;
}

/** Last timer drain outcome (monitoring / tests). No secret values. */
export function peekFiscalSaleQueueLastDrainSummary(): FiscalSaleQueueDrainSummary {
  return lastDrainSummary;
}

function failureReason(err: unknown): string {
  if (err instanceof Error && err.name) return err.name;
  return "unknown_error";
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

async function drainOrganizationBacklog(organizationId: string): Promise<number> {
  const store = getFiscalSaleQueueStore();
  if (!store) return 0;
  const targets = await store.listBacklogDrainTargetsForOrganization(organizationId);
  let touched = 0;
  for (const { fiscalDeviceId } of targets) {
    try {
      touched += await drainDeviceBacklog(organizationId, fiscalDeviceId);
    } catch (err) {
      console.error("[era-fiscal] fiscal sale queue device drain failed", {
        organizationId,
        fiscalDeviceId,
        reason: failureReason(err),
      });
    }
  }
  return touched;
}

/**
 * Drain durable fiscal backlog per org from the orch pool (SHARED) or process bind (DEDICATED).
 * Does not require a new guest sale.
 */
export async function drainAllFiscalSaleQueueBacklog(): Promise<FiscalSaleQueueDrainSummary> {
  const empty: FiscalSaleQueueDrainSummary = { touched: 0, orgFailures: [] };
  const store = getFiscalSaleQueueStore();
  if (!store) {
    lastDrainSummary = empty;
    return empty;
  }
  if (draining) {
    return lastDrainSummary;
  }
  draining = true;
  const orgFailures: FiscalSaleQueueDrainOrgFailure[] = [];
  let touched = 0;
  try {
    const ctx = drainContext;
    if (!ctx?.listOrganizationIds || !ctx.runInOrganization) {
      lastDrainSummary = empty;
      return empty;
    }
    let organizationIds: string[];
    try {
      organizationIds = await ctx.listOrganizationIds();
    } catch (err) {
      console.error("[era-fiscal] fiscal sale queue org list failed", {
        reason: failureReason(err),
      });
      lastDrainSummary = empty;
      return empty;
    }
    if (!organizationIds.length) {
      lastDrainSummary = empty;
      return empty;
    }
    for (const organizationId of organizationIds) {
      try {
        touched += await ctx.runInOrganization(organizationId, () =>
          drainOrganizationBacklog(organizationId),
        );
      } catch (err) {
        const reason = failureReason(err);
        orgFailures.push({ organizationId, reason });
        console.error("[era-fiscal] fiscal sale queue org drain failed", {
          organizationId,
          reason,
        });
      }
    }
    const summary = { touched, orgFailures };
    lastDrainSummary = summary;
    return summary;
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
      console.error("[era-fiscal] fiscal sale queue drain failed", {
        reason: failureReason(err),
      }),
    );
  }, intervalMs);
  if (typeof timer.unref === "function") timer.unref();
}

export function stopFiscalSaleQueueBackgroundDrainForTests(): void {
  if (timer) clearInterval(timer);
  timer = undefined;
  draining = false;
  drainContext = undefined;
  lastDrainSummary = { touched: 0, orgFailures: [] };
}