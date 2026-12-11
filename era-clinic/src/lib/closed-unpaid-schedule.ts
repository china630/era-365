import {
  isClosedUnpaidNightSlot,
} from "@/domain/ops/closed-unpaid";
import { sweepClosedUnpaid } from "@/domain/ops/closed-unpaid-sweep.service";

function bakuWallParts(now = new Date()): { hour: number; minute: number; key: string } {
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
  const hour = Number(pick("hour") || "-1");
  const minute = Number(pick("minute") || "-1");
  return {
    hour,
    minute,
    key: `${pick("year")}-${pick("month")}-${pick("day")}T${pick("hour")}:${pick("minute")}`,
  };
}

let lastSlot = "";
let timer: ReturnType<typeof setInterval> | undefined;
let running = false;

/** Every pool tenant at 00:30 Asia/Baku. Not gated by the NO_SHOW opt-in. */
export async function runClosedUnpaidSweepAllOrgs(now = new Date()): Promise<{
  byOrganization: unknown[];
}> {
  if (running) return { byOrganization: [] };
  const wall = bakuWallParts(now);
  if (!isClosedUnpaidNightSlot(wall.hour, wall.minute)) return { byOrganization: [] };
  running = true;
  try {
    const { fetchClinicPoolOrganizationIds } = await import("@/lib/cron-organization-ids");
    const { runWithSatelliteTenant } = await import(
      /* webpackIgnore: true */ "@era/satellite-kit"
    );
    let orgs: string[];
    try {
      orgs = await fetchClinicPoolOrganizationIds();
    } catch (err) {
      console.error("[clinic] closed-unpaid pool list failed", err);
      return { byOrganization: [{ error: "pool_registry_failed" }] };
    }
    if (!orgs.length) {
      console.warn("[clinic] closed-unpaid sweep skipped: pool_registry_empty");
      return { byOrganization: [{ error: "pool_registry_empty" }] };
    }
    const byOrganization = [];
    for (const organizationId of orgs) {
      const part = await runWithSatelliteTenant({ organizationId }, async () => {
        const result = await sweepClosedUnpaid(now);
        return { organizationId, ...result };
      });
      byOrganization.push(part);
    }
    return { byOrganization };
  } finally {
    running = false;
  }
}

/** In-process tick. Fires only at 00:30 Asia/Baku (not 02:00–02:45, not 03:30). */
export function startClosedUnpaidSweepSchedule(): void {
  if (timer) return;
  const tick = () => {
    const wall = bakuWallParts();
    if (!isClosedUnpaidNightSlot(wall.hour, wall.minute)) return;
    if (wall.key === lastSlot) return;
    lastSlot = wall.key;
    void runClosedUnpaidSweepAllOrgs()
      .then((result) =>
        console.info("[clinic] closed-unpaid sweep", JSON.stringify(result)),
      )
      .catch((err) => console.error("clinic closed-unpaid sweep failed", err));
  };
  timer = setInterval(tick, 20_000);
  if (typeof timer.unref === "function") timer.unref();
}
