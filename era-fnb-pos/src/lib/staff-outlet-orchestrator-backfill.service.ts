import { getSecret } from "@era/satellite-kit/secrets";
import { exportStaffOutletAccessForBackfill } from "@/lib/staff-outlet-access.service";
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

export function getStaffOutletBackfillState(): StaffOutletBackfillRunState {
  return { ...state };
}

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

async function pushBackfillForOrg(
  organizationId: string,
  base: string,
  token: string,
): Promise<void> {
  const registryOpsCodes = await fetchRegistryOpsCodes(organizationId, base, token);
  const exported = await exportStaffOutletAccessForBackfill(organizationId, registryOpsCodes);
  if (exported.fnbOnlyOutlets.length > 0) {
    console.warn(
      `[fnb-pos] staff-outlet backfill org=${organizationId} F&B-only outlets (register in CP Structure):`,
      exported.fnbOnlyOutlets,
    );
  }
  if (exported.rows.length === 0) return;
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
  const body = (await res.json()) as { skipped?: unknown[] };
  if (body.skipped?.length) {
    console.warn(`[fnb-pos] orchestrator backfill skipped for org=${organizationId}:`, body.skipped);
  }
}

async function runOnce(): Promise<void> {
  const base = orchBase();
  const token = serviceToken();
  if (!base) {
    throw new Error("ORCHESTRATOR_URL or CONTROL_PLANE_URL is not configured");
  }
  if (!token) {
    throw new Error("SATELLITE_EVENT_SERVICE_TOKEN is not available in managed secrets");
  }
  const orgRows = await prisma.staffRoster.findMany({
    where: { outletId: { not: null }, cpEmploymentId: { not: null } },
    select: { organizationId: true },
    distinct: ["organizationId"],
  });
  for (const { organizationId } of orgRows) {
    await pushBackfillForOrg(organizationId, base, token);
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

async function attemptBackfill() {
  if (state.running) return;
  state = {
    ...state,
    running: true,
    lastAttemptAt: new Date().toISOString(),
    attemptCount: state.attemptCount + 1,
  };
  try {
    await runOnce();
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
  void attemptBackfill();
}