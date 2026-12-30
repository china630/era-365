import { PrismaClient } from "@prisma/client";
import { getSecret } from "@era/satellite-kit/secrets";
import { runWithSatelliteTenant } from "@era/satellite-kit";
import {
  applyOrchestratorBackfillRevisionsToFnb,
  exportStaffOutletAccessForBackfill,
  reconcileZeroCpRevisionAfterOrchImport,
} from "@/lib/staff-outlet-access.service";
import { flushStaffOutletOrchestratorPending } from "@/lib/staff-outlet-orch-notify.service";
import { prisma } from "@/lib/prisma";

export type StaffOutletBackfillRunState = {
  running: boolean;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  attemptCount: number;
};

let state: StaffOutletBackfillRunState = {
  running: false,
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastError: null,
  attemptCount: 0,
};

let discoverPrisma: PrismaClient | undefined;

function discoveryClient(): PrismaClient {
  if (!discoverPrisma) {
    discoverPrisma = new PrismaClient({ log: ["error"] });
  }
  return discoverPrisma;
}

export function getStaffOutletBackfillState(): StaffOutletBackfillRunState {
  return { ...state };
}

const BACKFILL_SETTING_KEY = "staff_outlet_orch_backfill_v1";

function orchBase(): string {
  return (
    process.env.ORCHESTRATOR_URL?.trim() ||
    process.env.CONTROL_PLANE_URL?.trim() ||
    ""
  ).replace(/\/$/, "");
}

function serviceToken(): string | null {
  const own = getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
  if ((process.env.NODE_ENV ?? "").toLowerCase() === "production") {
    return own || null;
  }
  return own || getSecret("CONTROL_PLANE_SERVICE_TOKEN").trim() || null;
}

async function fetchRegistryOpsCodes(
  organizationId: string,
  base: string,
  token: string,
): Promise<string[]> {
  const res = await fetch(
    `${base}/v1/internal/workforce/fnb/registry-ops-codes?organizationId=${encodeURIComponent(organizationId)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "x-service-token": token,
      },
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`registry-ops-codes ${res.status} ${text.slice(0, 120)}`);
  }
  const body = (await res.json()) as { codes?: string[] };
  return Array.isArray(body.codes) ? body.codes : [];
}

async function orgBackfillCompleted(organizationId: string): Promise<boolean> {
  const row = await prisma.fnbSetting.findFirst({
    where: { organizationId, outletId: null, key: BACKFILL_SETTING_KEY },
    select: { id: true },
  });
  return Boolean(row);
}

async function markOrgBackfillCompleted(organizationId: string): Promise<void> {
  const existing = await prisma.fnbSetting.findFirst({
    where: { organizationId, outletId: null, key: BACKFILL_SETTING_KEY },
    select: { id: true },
  });
  if (existing) return;
  await prisma.fnbSetting.create({
    data: {
      organizationId,
      key: BACKFILL_SETTING_KEY,
      valueJson: { completedAt: new Date().toISOString() },
    },
  });
}

async function pushBackfillForOrg(
  organizationId: string,
  base: string,
  token: string,
  options: { force?: boolean },
): Promise<void> {
  await runWithSatelliteTenant({ organizationId }, async () => {
    await flushStaffOutletOrchestratorPending(organizationId);
    if (!options.force && (await orgBackfillCompleted(organizationId))) {
      return;
    }
    const registryOpsCodes = await fetchRegistryOpsCodes(organizationId, base, token);
    const exported = await exportStaffOutletAccessForBackfill(organizationId, registryOpsCodes);
    if (exported.fnbOnlyOutlets.length > 0) {
      console.warn(
        `[fnb-pos] staff-outlet backfill org=${organizationId} F&B-only outlets (register in CP Structure):`,
        exported.fnbOnlyOutlets,
      );
    }
    if (exported.rows.length === 0) {
      await markOrgBackfillCompleted(organizationId);
      return;
    }
    const res = await fetch(`${base}/v1/internal/workforce/fnb/staff-outlet-access/backfill`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "x-service-token": token,
      },
      body: JSON.stringify({ organizationId, rows: exported.rows }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`orchestrator backfill ${res.status} ${text.slice(0, 200)}`);
    }
    const body = (await res.json()) as {
      skipped?: Array<{
        cpEmploymentId: string;
        outletCode: string;
        reason: string;
        orchRevision?: number;
      }>;
      upserted?: number;
      applied?: Array<{ cpEmploymentId: string; outletCode: string; revision: number }>;
    };
    if (body.skipped?.length) {
      console.warn(`[fnb-pos] orchestrator backfill skipped for org=${organizationId}:`, body.skipped);
    }
    await applyOrchestratorBackfillRevisionsToFnb(
      organizationId,
      body.applied ?? [],
      body.skipped ?? [],
    );
    await reconcileZeroCpRevisionAfterOrchImport(organizationId);
    if ((body.upserted ?? 0) > 0 || exported.rows.length > 0) {
      await markOrgBackfillCompleted(organizationId);
    }
  });
}

export async function discoverStaffOutletBackfillOrganizationIds(): Promise<string[]> {
  const client = discoveryClient();
  const orgRows = await client.staffRoster.findMany({
    where: { outletId: { not: null }, cpEmploymentId: { not: null } },
    select: { organizationId: true },
    distinct: ["organizationId"],
  });
  return orgRows.map((r) => r.organizationId);
}

async function runOnce(options: { force?: boolean } = {}): Promise<void> {
  const base = orchBase();
  const token = serviceToken();
  if (!base) {
    throw new Error("ORCHESTRATOR_URL or CONTROL_PLANE_URL is not configured");
  }
  if (!token) {
    throw new Error("SATELLITE_EVENT_SERVICE_TOKEN is not available in managed secrets");
  }
  const organizationIds = await discoverStaffOutletBackfillOrganizationIds();
  for (const organizationId of organizationIds) {
    await pushBackfillForOrg(organizationId, base, token, options);
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
let stopped = false;

function scheduleRetry(delayMs: number) {
  if (stopped) return;
  timer = setTimeout(() => {
    void attemptBackfill();
  }, delayMs);
}

async function attemptBackfill(options: { force?: boolean } = {}) {
  if (state.running) return;
  state = {
    ...state,
    running: true,
    lastAttemptAt: new Date().toISOString(),
    attemptCount: state.attemptCount + 1,
  };
  try {
    await runOnce(options);
    state = {
      ...state,
      running: false,
      lastSuccessAt: new Date().toISOString(),
      lastError: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[fnb-pos] staff-outlet orchestrator backfill failed:", message);
    state = {
      ...state,
      running: false,
      lastError: message,
    };
    const backoff = Math.min(300_000, 5_000 * Math.max(1, state.attemptCount));
    scheduleRetry(backoff);
  }
}

/** Starts background CP backfill; does not block HTTP listen. */
export function startStaffOutletOrchestratorBackfillWorker(): void {
  stopped = false;
  scheduleRetry(2_000);
}

export function stopStaffOutletOrchestratorBackfillWorker(): void {
  stopped = true;
  if (timer) clearTimeout(timer);
}

export function triggerStaffOutletOrchestratorBackfillNow(): void {
  void attemptBackfill({ force: true });
}