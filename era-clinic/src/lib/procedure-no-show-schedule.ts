import {
  resolveNoShowSweepYmd,
  sweepNoShowScheduled,
  sweepUnpaidMissed,
} from "@/domain/procedure/procedure-day-close.service";
import { getTenantWorkHours } from "@/domain/settings/scheduling-settings";

/** Asia/Baku wall time for the nightly previous-day close. */
const TARGET_HOUR = 0;
const TARGET_MINUTE = 30;

function bakuMinuteKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Baku",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")}T${pick("hour")}:${pick("minute")}`;
}

function isTargetSlot(now = new Date()): boolean {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Baku",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "-1");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "-1");
  return hour === TARGET_HOUR && minute === TARGET_MINUTE;
}

let lastSlot = "";
let timer: ReturnType<typeof setInterval> | undefined;
let running = false;

/**
 * SHARED pool: run yesterday (or resolveNoShowSweepYmd) no-show + unpaid for each org.
 * Same work as POST /api/cron/procedure-no-show-sweep without HTTP/secret.
 */
export async function runProcedureNoShowSweepAllOrgs(now = new Date()): Promise<{
  byOrganization: unknown[];
}> {
  if (running) return { byOrganization: [] };
  running = true;
  try {
    const { fetchClinicPoolOrganizationIds } = await import("@/lib/cron-organization-ids");
    const { runWithSatelliteTenant } = await import("@era/satellite-kit");
    let orgs: string[];
    try {
      orgs = await fetchClinicPoolOrganizationIds();
    } catch (err) {
      console.error("[clinic] procedure no-show pool list failed", err);
      return { byOrganization: [{ error: "pool_registry_failed" }] };
    }
    if (!orgs.length) {
      console.warn("[clinic] procedure no-show sweep skipped: pool_registry_empty");
      return { byOrganization: [{ error: "pool_registry_empty" }] };
    }
    const byOrganization = [];
    for (const organizationId of orgs) {
      const part = await runWithSatelliteTenant({ organizationId }, async () => {
        const hours = await getTenantWorkHours();
        const ymd = resolveNoShowSweepYmd(now, hours.dayStartHour);
        const noShows = await sweepNoShowScheduled(now, { ymd, forceEod: true });
        const unpaidMissed = await sweepUnpaidMissed(now, { ymd });
        return { organizationId, ...noShows, unpaidMissed, ymd };
      });
      byOrganization.push(part);
    }
    return { byOrganization };
  } finally {
    running = false;
  }
}

/** In-process 00:30 Asia/Baku tick (idempotent). Does not boot-fire a full sweep. */
export function startProcedureNoShowSweepSchedule(): void {
  if (timer) return;
  const tick = () => {
    if (!isTargetSlot()) return;
    const key = bakuMinuteKey();
    if (key === lastSlot) return;
    lastSlot = key;
    void runProcedureNoShowSweepAllOrgs()
      .then((result) =>
        console.info("[clinic] procedure no-show sweep", JSON.stringify(result)),
      )
      .catch((err) => console.error("clinic procedure no-show sweep failed", err));
  };
  timer = setInterval(tick, 20_000);
  if (typeof timer.unref === "function") timer.unref();
}
